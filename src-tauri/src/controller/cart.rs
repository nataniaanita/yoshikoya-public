use crate::entity::{mscart, mscartitem};
use crate::{state::AppState, ApiResponse};
use sea_orm::{ActiveModelTrait, ColumnTrait, EntityTrait, QueryFilter, Set};
use serde::{Deserialize, Serialize};
use tauri::State;

#[tauri::command]
pub async fn add_item_to_cart(
    state: State<'_, AppState>,
    user_id: i32,
    menu_id: i32,
    quantity: i32,
) -> Result<ApiResponse<String>, String> {
    println!("add_item_to_cart called with user_id: {}", user_id);

    let cart = mscart::Entity::find()
        .filter(mscart::Column::UserId.eq(user_id))
        .one(&state.database)
        .await
        .map_err(|e| format!("DB error (find cart): {}", e))?;

    let cart_id = if let Some(c) = cart {
        c.cart_id
    } else {
        let new_cart = mscart::ActiveModel {
            user_id: Set(user_id),
            ..Default::default()
        };

        new_cart
            .insert(&state.database)
            .await
            .map_err(|e| format!("Insert cart failed: {}", e))?
            .cart_id
    };

    if let Some(existing_item) = mscartitem::Entity::find()
        .filter(mscartitem::Column::CartId.eq(cart_id))
        .filter(mscartitem::Column::MenuId.eq(menu_id))
        .one(&state.database)
        .await
        .map_err(|e| format!("DB error (check item): {}", e))?
    {
        let mut model = mscartitem::ActiveModel::from(existing_item);
        model.quantity = Set(quantity);
        model
            .update(&state.database)
            .await
            .map_err(|e| format!("Update item failed: {}", e))?;
    } else {
        let new_item = mscartitem::ActiveModel {
            cart_id: Set(cart_id),
            menu_id: Set(menu_id),
            quantity: Set(quantity),
            ..Default::default()
        };
        new_item
            .insert(&state.database)
            .await
            .map_err(|e| format!("Insert item failed: {}", e))?;
    }

    println!(
        "Item inserted/updated: menu_id = {}, qty = {}",
        menu_id, quantity
    );

    Ok(ApiResponse::success("Item added to cart".to_string()))
}

use crate::entity::msmenu;

#[derive(Serialize)]
pub struct CartItemDto {
    pub menu_id: i32,
    pub name: String,
    pub price: i32,
    pub quantity: i32,
}

#[tauri::command]
pub async fn view_cart_items(
    state: State<'_, AppState>,
    user_id: i32,
) -> Result<ApiResponse<Vec<CartItemDto>>, String> {
    println!("view_cart_items called with user_id: {}", user_id);
    let cart = mscart::Entity::find()
        .filter(mscart::Column::UserId.eq(user_id))
        .one(&state.database)
        .await
        .map_err(|e| format!("DB error: {}", e))?;

    if let Some(cart) = cart {
        let items = mscartitem::Entity::find()
            .filter(mscartitem::Column::CartId.eq(cart.cart_id))
            .find_also_related(msmenu::Entity)
            .all(&state.database)
            .await
            .map_err(|e| format!("Failed to get cart items: {}", e))?;

        println!("Fetched items: {}", items.len());

        let result = items
            .into_iter()
            .filter_map(|(cartitem, menu)| {
                if menu.is_none() {
                    println!(
                        "[WARNING] No menu found for cart_item_id={} menu_id={}",
                        cartitem.item_id, cartitem.menu_id
                    );
                }

                menu.map(|m| CartItemDto {
                    menu_id: m.menu_id,
                    name: m.name,
                    price: m.price,
                    quantity: cartitem.quantity,
                })
            })
            .collect();

        Ok(ApiResponse::success(result))
    } else {
        Ok(ApiResponse::success(vec![]))
    }
}

#[tauri::command]
pub async fn remove_item_from_cart(
    state: State<'_, AppState>,
    user_id: i32,
    menu_id: i32,
) -> Result<ApiResponse<String>, String> {
    let cart = mscart::Entity::find()
        .filter(mscart::Column::UserId.eq(user_id))
        .one(&state.database)
        .await
        .map_err(|e| e.to_string())?;

    if let Some(cart) = cart {
        mscartitem::Entity::delete_many()
            .filter(mscartitem::Column::CartId.eq(cart.cart_id))
            .filter(mscartitem::Column::MenuId.eq(menu_id))
            .exec(&state.database)
            .await
            .map_err(|e| format!("Failed to remove item: {}", e))?;
    }

    Ok(ApiResponse::success("Item removed from cart".to_string()))
}
