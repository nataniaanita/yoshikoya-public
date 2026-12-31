use crate::entity::{msmenu, mstransaction, mstransactionitem, msuser, msvoucher, msuservoucher};
use crate::AppState;
use super::cache::{fetch_from_cache, remove_from_cache, save_to_cache};
use chrono::Utc;
use num_traits::{cast::ToPrimitive, FromPrimitive};
use rust_decimal::Decimal;
use sea_orm::{ActiveModelTrait, ColumnTrait, EntityTrait, QueryFilter, Set, TransactionTrait, PaginatorTrait};
use serde::{Deserialize, Serialize};
use std::error::Error as StdError;
use tauri::State;

#[derive(Debug)]
struct TransactionError(String);

impl std::fmt::Display for TransactionError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        write!(f, "{}", self.0)
    }
}

impl StdError for TransactionError {}

#[derive(Serialize, Deserialize, Debug, Clone)]
pub struct TransactionItem {
    pub menu_id: i32,
    pub name: String,
    pub price: f64,
    pub quantity: i32,
}

#[derive(Serialize, Deserialize, Debug, Clone)]
pub struct TransactionRequest {
    pub items: Vec<TransactionItem>,
    pub voucher_id: Option<i32>,
    pub transaction_type: String,
    pub user_id: i32,
    pub branch_id: Option<i32>,
}

#[derive(Serialize, Deserialize, Debug, Clone)]
pub struct TransactionResponse {
    pub status: String,
    pub message: String,
    pub data: Option<TransactionData>,
}

#[derive(Serialize, Deserialize, Debug, Clone)]
pub struct TransactionData {
    pub transaction_id: i32,
    pub total_price: f64,
    pub discount_amount: f64,
    pub final_price: f64,
    pub items: Vec<TransactionItemResponse>,
    pub transaction_type: String,
    pub transaction_date: String,
    pub status: String,
}

#[derive(Serialize, Deserialize, Debug, Clone)]
pub struct TransactionItemResponse {
    pub item_id: i32,
    pub menu_id: i32,
    pub name: String,
    pub price: f64,
    pub quantity: i32,
    pub status: String,
}

#[tauri::command]
pub async fn process_transaction(
    state: State<'_, AppState>,
    transaction_req: TransactionRequest,
) -> Result<TransactionResponse, String> {
    let db = &state.database;
    let redis_pool = &state.redis_pool; 

    let customer_id = transaction_req.user_id;
    let customer = msuser::Entity::find_by_id(customer_id)
        .one(db)
        .await
        .map_err(|e| e.to_string())?
        .ok_or("Customer not found")?;

    let branch_id = transaction_req.branch_id.unwrap_or(1);

    let total_price: f64 = transaction_req
        .items
        .iter()
        .map(|item| item.price * item.quantity as f64)
        .sum();

    let mut discount_amount = 0.0;
    if let Some(voucher_id) = transaction_req.voucher_id {
        let voucher = msvoucher::Entity::find_by_id(voucher_id)
            .one(db)
            .await
            .map_err(|e| e.to_string())?;
        if let Some(v) = voucher {
            if v.status == "active" && v.expiry_date >= chrono::Local::now().date_naive() {
                let existing_usage = msuservoucher::Entity::find()
                    .filter(msuservoucher::Column::UserId.eq(customer_id))
                    .filter(msuservoucher::Column::VoucherId.eq(voucher_id))
                    .one(db)
                    .await
                    .map_err(|e| e.to_string())?;
                if existing_usage.is_some() {
                    return Err("Voucher already used or reserved by this user".to_string());
                }

                let voucher_usage = msuservoucher::ActiveModel {
                    user_id: Set(customer_id),
                    voucher_id: Set(voucher_id),
                    ..Default::default()
                };
                voucher_usage.insert(db).await.map_err(|e| format!("Failed to reserve voucher: {}", e))?;

                discount_amount = total_price * (v.discount / 100.0);
            } else {
                return Err("Voucher is inactive or expired".to_string());
            }
        } else {
            return Err("Voucher not found".to_string());
        }
    }

    let final_price = total_price - discount_amount;

    let transaction_result = db
        .transaction::<_, _, TransactionError>(|txn| {
            Box::pin(async move {
                let cashiers = msuser::Entity::find()
                    .filter(msuser::Column::Role.eq("cashier"))
                    .all(txn)
                    .await
                    .map_err(|e| TransactionError(e.to_string()))?;

                let mut cashier_workload = Vec::new();
                for cashier in &cashiers {
                    let transaction_count = mstransaction::Entity::find()
                        .filter(mstransaction::Column::CashierId.eq(cashier.userid))
                        .filter(mstransaction::Column::Status.is_in(vec!["pending", "processing"]))
                        .count(txn)
                        .await
                        .map_err(|e| TransactionError(e.to_string()))?;
                    cashier_workload.push((cashier.userid, transaction_count));
                }
                let selected_cashier_id = cashier_workload
                    .into_iter()
                    .min_by_key(|&(_, count)| count)
                    .map(|(id, _)| id)
                    .ok_or(TransactionError("No available cashiers".to_string()))?;

                let transaction_model = mstransaction::ActiveModel {
                    transaction_id: Default::default(),
                    customer_id: Set(Some(customer_id)),
                    cashier_id: Set(Some(selected_cashier_id)),
                    branch_id: Set(Some(branch_id)),
                    voucher_id: Set(transaction_req.voucher_id),
                    transaction_date: Set(Some(Utc::now().naive_utc())),
                    r#type: Set(transaction_req.transaction_type.clone()),
                    status: Set(Some("pending".to_string())),
                    total_price: Set(Decimal::from_f64(total_price).unwrap_or_default()),
                    discount_amount: Set(Some(
                        Decimal::from_f64(discount_amount).unwrap_or_default(),
                    )),
                    final_price: Set(Decimal::from_f64(final_price).unwrap_or_default()),
                };

                let transaction = transaction_model
                    .insert(txn)
                    .await
                    .map_err(|e| TransactionError(e.to_string()))?;
                let transaction_id = transaction.transaction_id;

                let waiters = msuser::Entity::find()
                    .filter(msuser::Column::Role.eq("waiter"))
                    .all(txn)
                    .await
                    .map_err(|e| TransactionError(e.to_string()))?;

                let mut waiter_workload = Vec::new();
                for waiter in &waiters {
                    let item_count = mstransactionitem::Entity::find()
                        .filter(mstransactionitem::Column::WaiterId.eq(waiter.userid))
                        .filter(mstransactionitem::Column::Status.is_in(vec!["ordered", "processing"]))
                        .count(txn)
                        .await
                        .map_err(|e| TransactionError(e.to_string()))?;
                    waiter_workload.push((waiter.userid, item_count));
                }
                let selected_waiter_id = waiter_workload
                    .into_iter()
                    .min_by_key(|&(_, count)| count)
                    .map(|(id, _)| id)
                    .ok_or(TransactionError("No available waiters".to_string()))?;

                let chefs = msuser::Entity::find()
                    .filter(msuser::Column::Role.eq("chef"))
                    .all(txn)
                    .await
                    .map_err(|e| TransactionError(e.to_string()))?;

                let mut chef_workload = Vec::new();
                for chef in &chefs {
                    let item_count = mstransactionitem::Entity::find()
                        .filter(mstransactionitem::Column::ChefId.eq(chef.userid))
                        .filter(mstransactionitem::Column::Status.is_in(vec!["ordered", "cooking"]))
                        .count(txn)
                        .await
                        .map_err(|e| TransactionError(e.to_string()))?;
                    chef_workload.push((chef.userid, item_count));
                }
                let selected_chef_id = chef_workload
                    .into_iter()
                    .min_by_key(|&(_, count)| count)
                    .map(|(id, _)| id)
                    .ok_or(TransactionError("No available chefs".to_string()))?;

                let mut transaction_items = Vec::new();
                for item in &transaction_req.items {
                    let menu = msmenu::Entity::find_by_id(item.menu_id)
                        .one(txn)
                        .await
                        .map_err(|e| TransactionError(e.to_string()))?
                        .ok_or_else(|| {
                            TransactionError(format!("Menu item {} not found", item.menu_id))
                        })?;

                    let item_model = mstransactionitem::ActiveModel {
                        item_id: Default::default(),
                        transaction_id: Set(Some(transaction_id)),
                        menu_id: Set(Some(item.menu_id)),
                        quantity: Set(item.quantity),
                        price: Set(Decimal::from_f64(item.price).unwrap_or_default()),
                        status: Set(Some("ordered".to_string())),
                        waiter_id: Set(Some(selected_waiter_id)),
                        chef_id: Set(Some(selected_chef_id)),
                    };

                    let transaction_item = item_model
                        .insert(txn)
                        .await
                        .map_err(|e| TransactionError(e.to_string()))?;

                    transaction_items.push(TransactionItemResponse {
                        item_id: transaction_item.item_id,
                        menu_id: item.menu_id,
                        name: menu.name.clone(),
                        price: item.price,
                        quantity: item.quantity,
                        status: transaction_item.status.clone().unwrap_or_default(),
                    });
                }

                Ok(TransactionData {
                    transaction_id,
                    total_price,
                    discount_amount,
                    final_price,
                    items: transaction_items,
                    transaction_type: transaction_req.transaction_type.clone(),
                    status: "pending".to_string(),
                    transaction_date: transaction
                        .transaction_date
                        .map(|d| d.to_string())
                        .unwrap_or_default(),
                })
            })
        })
        .await;

    match transaction_result {
        Ok(data) => {
            let response = TransactionResponse {
                status: "success".to_string(),
                message: "Transaction created successfully".to_string(),
                data: Some(data.clone()),
            };

            let cache_key = format!("transaction:{}", data.transaction_id);
            save_to_cache(redis_pool, &cache_key, &response, 300).await;

            let user_cache_key = format!("user_transactions:{}", transaction_req.user_id);
            if let Some(mut cached_transactions) = fetch_from_cache::<Vec<TransactionData>>(redis_pool, &user_cache_key).await {
                cached_transactions.push(data.clone());
                save_to_cache(redis_pool, &user_cache_key, &cached_transactions, 300).await;
            } else {
                save_to_cache(redis_pool, &user_cache_key, &vec![data], 300).await;
            }

            Ok(response)
        },
        Err(e) => Ok(TransactionResponse {
            status: "error".to_string(),
            message: e.to_string(),
            data: None,
        }),
    }
}

#[tauri::command]
pub async fn finalize_transaction(
    state: State<'_, AppState>,
    transaction_id: i32,
    user_id: i32,
) -> Result<TransactionResponse, String> {
    let db = &state.database;
    let redis_pool = &state.redis_pool;

    let user = msuser::Entity::find_by_id(user_id)
        .one(db)
        .await
        .map_err(|e| e.to_string())?
        .ok_or("User not found".to_string())?;

    let transaction = mstransaction::Entity::find_by_id(transaction_id)
        .one(db)
        .await
        .map_err(|e| e.to_string())?
        .ok_or("Transaction not found".to_string())?;

    if transaction.status != Some("pending".to_string()) {
        return Err("Only pending transactions can be finalized".to_string());
    }

    let items = mstransactionitem::Entity::find()
        .filter(mstransactionitem::Column::TransactionId.eq(transaction_id))
        .all(db)
        .await
        .map_err(|e| e.to_string())?;

    match (transaction.r#type.as_str(), user.role.as_str()) {
        ("dine_in", "cashier") => {
            let all_served = items.iter().all(|item| item.status == Some("served".to_string()));
            if !all_served {
                return Err("All items must be served to finalize a dine-in transaction".to_string());
            }
        }
        ("delivery", "delivery") => {
            let all_delivered = items.iter().all(|item| item.status == Some("delivered".to_string()));
            if !all_delivered {
                return Err("All items must be delivered to finalize a delivery transaction".to_string());
            }
        }
        _ => {
            return Err("Unauthorized: Invalid role or transaction type for finalization".to_string());
        }
    }

    let mut transaction_model: mstransaction::ActiveModel = transaction.into();
    transaction_model.status = Set(Some("completed".to_string()));
    let updated_transaction = transaction_model
        .update(db)
        .await
        .map_err(|e| e.to_string())?;

    let cache_key = format!("transaction:{}", transaction_id);
    remove_from_cache(redis_pool, &cache_key).await;

    let user_cache_key = format!("user_transactions:{}", updated_transaction.customer_id.unwrap_or_default());
    remove_from_cache(redis_pool, &user_cache_key).await;

    get_transaction_by_id(state, transaction_id).await
}

#[tauri::command]
pub async fn get_transaction_by_id(
    state: State<'_, AppState>,
    transaction_id: i32,
) -> Result<TransactionResponse, String> {
    let db = &state.database;
    let redis_pool = &state.redis_pool;

    let cache_key = format!("transaction:{}", transaction_id);
    if let Some(cached_response) = fetch_from_cache::<TransactionResponse>(redis_pool, &cache_key).await {
        return Ok(cached_response);
    }

    let transaction = mstransaction::Entity::find_by_id(transaction_id)
        .one(db)
        .await
        .map_err(|e| e.to_string())?
        .ok_or("Transaction not found")?;

    let items = mstransactionitem::Entity::find()
        .filter(mstransactionitem::Column::TransactionId.eq(transaction_id))
        .all(db)
        .await
        .map_err(|e| e.to_string())?;

    let mut transaction_items = Vec::new();
    for item in items {
        let menu = msmenu::Entity::find_by_id(item.menu_id.unwrap_or_default())
            .one(db)
            .await
            .map_err(|e| e.to_string())?
            .ok_or(format!(
                "Menu item {} not found",
                item.menu_id.unwrap_or_default()
            ))?;

        transaction_items.push(TransactionItemResponse {
            item_id: item.item_id,
            menu_id: item.menu_id.unwrap_or_default(),
            name: menu.name,
            price: item.price.to_f64().unwrap_or_default(),
            quantity: item.quantity,
            status: item.status.unwrap_or_default(),
        });
    }

    let data = TransactionData {
        transaction_id: transaction.transaction_id,
        total_price: transaction.total_price.to_f64().unwrap_or_default(),
        discount_amount: transaction
            .discount_amount
            .unwrap_or_default()
            .to_f64()
            .unwrap_or_default(),
        final_price: transaction.final_price.to_f64().unwrap_or_default(),
        items: transaction_items,
        transaction_type: transaction.r#type,
        status: transaction.status.unwrap_or_default(),
        transaction_date: transaction
            .transaction_date
            .map(|d| d.to_string())
            .unwrap_or_default(),
    };

    let response = TransactionResponse {
        status: "success".to_string(),
        message: "Transaction retrieved successfully".to_string(),
        data: Some(data.clone()),
    };

    save_to_cache(redis_pool, &cache_key, &response, 300).await;

    if let Some(customer_id) = transaction.customer_id {
        let user_cache_key = format!("user_transactions:{}", customer_id);
        if let Some(mut cached_transactions) = fetch_from_cache::<Vec<TransactionData>>(redis_pool, &user_cache_key).await {
            if let Some(index) = cached_transactions.iter().position(|t| t.transaction_id == transaction_id) {
                cached_transactions[index] = data.clone();
            } else {
                cached_transactions.push(data.clone());
            }
            save_to_cache(redis_pool, &user_cache_key, &cached_transactions, 300).await;
        }
    }

    Ok(response)
}

#[tauri::command]
pub async fn update_transaction_item_status(
    state: State<'_, AppState>,
    item_id: i32,
    new_status: String,
    user_id: i32,
) -> Result<TransactionResponse, String> {
    let db = &state.database;
    let redis_pool = &state.redis_pool;

    let user = msuser::Entity::find_by_id(user_id)
        .one(db)
        .await
        .map_err(|e| e.to_string())?
        .ok_or("User not found")?;

    match new_status.as_str() {
        "cooking" | "cooked" => {
            if user.role != "chef" {
                return Err("Only chefs can update to cooking/cooked status".to_string());
            }
        }
        "served" => {
            if user.role != "waiter" {
                return Err("Only waiters can update to served status".to_string());
            }
        }
        "delivered" => {
            if user.role != "delivery" {
                return Err("Only delivery personnel can update to delivered status".to_string());
            }

            let item = mstransactionitem::Entity::find_by_id(item_id)
                .one(db)
                .await
                .map_err(|e| e.to_string())?
                .ok_or("Transaction item not found")?;

            let transaction =
                mstransaction::Entity::find_by_id(item.transaction_id.unwrap_or_default())
                    .one(db)
                    .await
                    .map_err(|e| e.to_string())?
                    .ok_or("Transaction not found")?;

            if transaction.r#type != "delivery" {
                return Err("Only delivery orders can be marked as delivered".to_string());
            }
        }
        _ => return Err("Invalid status".to_string()),
    }

    let item = mstransactionitem::Entity::find_by_id(item_id)
        .one(db)
        .await
        .map_err(|e| e.to_string())?
        .ok_or("Transaction item not found")?;

    let mut item_model: mstransactionitem::ActiveModel = item.clone().into();
    item_model.status = Set(Some(new_status));
    let updated_item = item_model.update(db).await.map_err(|e| e.to_string())?;

    let transaction_id = updated_item.transaction_id.unwrap_or_default();

    let cache_key = format!("transaction:{}", transaction_id);
    remove_from_cache(redis_pool, &cache_key).await;

    let transaction = mstransaction::Entity::find_by_id(transaction_id)
        .one(db)
        .await
        .map_err(|e| e.to_string())?
        .ok_or("Transaction not found")?;

    if let Some(customer_id) = transaction.customer_id {
        let user_cache_key = format!("user_transactions:{}", customer_id);
        remove_from_cache(redis_pool, &user_cache_key).await;
    }

    get_transaction_by_id(state, transaction_id).await
}

#[tauri::command]
pub async fn get_user_transactions(
    state: State<'_, AppState>,
    user_id: i32,
    role: String,
) -> Result<Vec<TransactionData>, String> {
    let db = &state.database;
    let redis_pool = &state.redis_pool;

    let cache_key = format!("user_transactions:{}", user_id);
    if let Some(cached_transactions) = fetch_from_cache::<Vec<TransactionData>>(redis_pool, &cache_key).await {
        return Ok(cached_transactions);
    }

    let transactions = match role.as_str() {
        "customer" => mstransaction::Entity::find()
            .filter(mstransaction::Column::CustomerId.eq(user_id))
            .all(db)
            .await
            .map_err(|e| e.to_string())?,
        "cashier" => mstransaction::Entity::find()
            .filter(mstransaction::Column::CashierId.eq(user_id))
            .all(db)
            .await
            .map_err(|e| e.to_string())?,
        "waiter" => {
            let items = mstransactionitem::Entity::find()
                .filter(mstransactionitem::Column::WaiterId.eq(user_id))
                .all(db)
                .await
                .map_err(|e| e.to_string())?;

            let transaction_ids: Vec<i32> = items
                .iter()
                .filter_map(|item| item.transaction_id)
                .collect::<std::collections::HashSet<_>>()
                .into_iter()
                .collect();

            mstransaction::Entity::find()
                .filter(mstransaction::Column::TransactionId.is_in(transaction_ids))
                .all(db)
                .await
                .map_err(|e| e.to_string())?
        }
        "chef" => {
            let items = mstransactionitem::Entity::find()
                .filter(mstransactionitem::Column::ChefId.eq(user_id))
                .all(db)
                .await
                .map_err(|e| e.to_string())?;

            let transaction_ids: Vec<i32> = items
                .iter()
                .filter_map(|item| item.transaction_id)
                .collect::<std::collections::HashSet<_>>()
                .into_iter()
                .collect();

            mstransaction::Entity::find()
                .filter(mstransaction::Column::TransactionId.is_in(transaction_ids))
                .all(db)
                .await
                .map_err(|e| e.to_string())?
        }
        _ => return Err("Invalid role for transaction retrieval".to_string()),
    };

    let mut transaction_data_list = Vec::new();

    for transaction in transactions {
        let items = mstransactionitem::Entity::find()
            .filter(mstransactionitem::Column::TransactionId.eq(transaction.transaction_id))
            .all(db)
            .await
            .map_err(|e| e.to_string())?;

        let mut transaction_items = Vec::new();
        for item in items {
            let menu = msmenu::Entity::find_by_id(item.menu_id.unwrap_or_default())
                .one(db)
                .await
                .map_err(|e| e.to_string())?
                .ok_or(format!(
                    "Menu item {} not found",
                    item.menu_id.unwrap_or_default()
                ))?;

            transaction_items.push(TransactionItemResponse {
                item_id: item.item_id,
                menu_id: item.menu_id.unwrap_or_default(),
                name: menu.name,
                price: item.price.to_f64().unwrap_or_default(),
                quantity: item.quantity,
                status: item.status.unwrap_or_default(),
            });
        }

        let transaction_data = TransactionData {
            transaction_id: transaction.transaction_id,
            total_price: transaction.total_price.to_f64().unwrap_or_default(),
            discount_amount: transaction
                .discount_amount
                .unwrap_or_default()
                .to_f64()
                .unwrap_or_default(),
            final_price: transaction.final_price.to_f64().unwrap_or_default(),
            transaction_type: transaction.r#type.clone(),
            status: transaction
                .status
                .clone()
                .unwrap_or_else(|| "unknown".to_string()),
            transaction_date: transaction
                .transaction_date
                .map(|date| date.to_string())
                .unwrap_or_default(),
            items: transaction_items,
        };

        transaction_data_list.push(transaction_data);
    }

    save_to_cache(redis_pool, &cache_key, &transaction_data_list, 300).await;

    Ok(transaction_data_list)
}

#[tauri::command]
pub async fn cancel_transaction(
    state: State<'_, AppState>,
    transaction_id: i32,
    user_id: i32,
) -> Result<TransactionResponse, String> {
    let db = &state.database;
    let redis_pool = &state.redis_pool;

    let transaction = mstransaction::Entity::find_by_id(transaction_id)
        .one(db)
        .await
        .map_err(|e| e.to_string())?
        .ok_or("Transaction not found")?;

    if transaction.status != Some("pending".to_string()) {
        return Err("Only pending transactions can be cancelled".to_string());
    }

    let user = msuser::Entity::find_by_id(user_id)
        .one(db)
        .await
        .map_err(|e| e.to_string())?
        .ok_or("User not found")?;

    if user.role != "cashier" && user.userid != transaction.customer_id.unwrap_or_default() {
        return Err("You don't have permission to cancel this transaction".to_string());
    }

    if let Some(voucher_id) = transaction.voucher_id {
        msuservoucher::Entity::delete_many()
            .filter(msuservoucher::Column::UserId.eq(transaction.customer_id.unwrap_or_default()))
            .filter(msuservoucher::Column::VoucherId.eq(voucher_id))
            .exec(db)
            .await
            .map_err(|e| format!("Failed to release voucher: {}", e))?;
    }

    let mut transaction_model: mstransaction::ActiveModel = transaction.into();
    transaction_model.status = Set(Some("cancelled".to_string()));
    let updated_transaction = transaction_model
        .update(db)
        .await
        .map_err(|e| e.to_string())?;

    let cache_key = format!("transaction:{}", transaction_id);
    remove_from_cache(redis_pool, &cache_key).await;

    let user_cache_key = format!("user_transactions:{}", updated_transaction.customer_id.unwrap_or_default());
    remove_from_cache(redis_pool, &user_cache_key).await;

    get_transaction_by_id(state, transaction_id).await
}