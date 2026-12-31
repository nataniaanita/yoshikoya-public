use crate::state::AppState;
use crate::entity::{msuservoucher, msvoucher, mstransaction};
use crate::ApiResponse;
use chrono::{NaiveDate, Utc};
use sea_orm::{ActiveModelTrait, ColumnTrait, EntityTrait, QueryFilter, Set, TransactionTrait};
use serde::Serialize;
use tauri::State;

#[derive(Serialize)]
pub struct VoucherDto {
    pub voucher_id: i32,
    pub name: String,
    pub status: String,
    pub expiry_date: String,
    pub discount: f64,
}

#[tauri::command]
pub async fn get_active_vouchers(
    state: State<'_, AppState>,
    user_id: i32,
) -> Result<ApiResponse<Vec<VoucherDto>>, String> {
    let now = Utc::now().naive_utc().date();

    let used_voucher_ids = msuservoucher::Entity::find()
        .filter(msuservoucher::Column::UserId.eq(user_id))
        .all(&state.database)
        .await
        .map_err(|e| e.to_string())?
        .into_iter()
        .map(|uv| uv.voucher_id)
        .collect::<Vec<i32>>();

    let vouchers = msvoucher::Entity::find()
        .filter(msvoucher::Column::Status.eq("active"))
        .filter(msvoucher::Column::ExpiryDate.gte(now))
        .filter(msvoucher::Column::VoucherId.is_not_in(used_voucher_ids))
        .all(&state.database)
        .await
        .map_err(|e| e.to_string())?;

    let result = vouchers
        .into_iter()
        .map(|v| {
            let date = v.expiry_date.format("%Y-%m-%d").to_string();
            VoucherDto {
                voucher_id: v.voucher_id,
                name: v.name,
                status: v.status,
                expiry_date: date,
                discount: v.discount,
            }
        })
        .collect();

    Ok(ApiResponse::success(result))
}

#[tauri::command]
pub async fn create_voucher(
    state: State<'_, AppState>,
    name: String,
    expiry_date: String,
    discount: f64,
) -> Result<ApiResponse<String>, String> {
    let parsed_date = NaiveDate::parse_from_str(&expiry_date, "%Y-%m-%d")
        .map_err(|e| format!("Invalid date format: {e}"))?;

    let now = Utc::now().naive_utc().date();
    if parsed_date < now {
        return Err("Expiry date cannot be in the past".to_string());
    }

    let voucher = msvoucher::ActiveModel {
        name: Set(name),
        status: Set("active".to_string()),
        expiry_date: Set(parsed_date),
        discount: Set(discount),
        ..Default::default()
    };

    voucher
        .insert(&state.database)
        .await
        .map_err(|e| format!("Failed to insert: {e}"))?;

    Ok(ApiResponse::success("Voucher created".to_string()))
}

#[tauri::command]
pub async fn use_voucher(
    state: State<'_, AppState>,
    user_id: i32,
    voucher_id: i32,
) -> Result<ApiResponse<String>, String> {
    let now = Utc::now().naive_utc().date();

    let voucher = msvoucher::Entity::find()
        .filter(msvoucher::Column::VoucherId.eq(voucher_id))
        .filter(msvoucher::Column::Status.eq("active"))
        .filter(msvoucher::Column::ExpiryDate.gte(now))
        .one(&state.database)
        .await
        .map_err(|e| e.to_string())?
        .ok_or("Voucher not found or invalid".to_string())?;

    let existing_usage = msuservoucher::Entity::find()
        .filter(msuservoucher::Column::UserId.eq(user_id))
        .filter(msuservoucher::Column::VoucherId.eq(voucher_id))
        .one(&state.database)
        .await
        .map_err(|e| e.to_string())?;

    if existing_usage.is_some() {
        return Err("Voucher already used or reserved by this user".to_string());
    }

    let usage = msuservoucher::ActiveModel {
        user_id: Set(user_id),
        voucher_id: Set(voucher_id),
        ..Default::default()
    };

    usage.insert(&state.database).await.map_err(|e| e.to_string())?;

    Ok(ApiResponse::success("Voucher reserved successfully".to_string()))
}