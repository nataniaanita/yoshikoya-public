use crate::entity::{msbranchstaff, msingredient, msnotification, msselleringredient, msuser};
use crate::state::AppState;
use crate::ApiResponse;
use sea_orm::{ActiveModelTrait, ColumnTrait, EntityTrait, QueryFilter, Set, TransactionTrait};
use serde::{Deserialize, Serialize};
use tauri::State;

#[derive(Deserialize)]
pub struct SupplyRequest {
    ingredient_id: i32,
    quantity: i32,
    branch_id: i32,
}

#[tauri::command]
pub async fn supply_ingredient_to_branch(
    state: State<'_, AppState>,
    payload: SupplyRequest,
) -> Result<bool, String> {
    if payload.quantity <= 0 {
        return Err("Invalid quantity".to_string());
    }

    let existing = msingredient::Entity::find()
        .filter(msingredient::Column::IngredientId.eq(payload.ingredient_id))
        .filter(msingredient::Column::BranchId.eq(payload.branch_id))
        .one(&state.database)
        .await
        .map_err(|e| format!("Failed to query ingredient: {e}"))?;

    match existing {
        Some(model) => {
            let new_stock = model.stock + payload.quantity;

            let mut active = msingredient::ActiveModel::from(model);
            active.stock = Set(new_stock);

            active
                .update(&state.database)
                .await
                .map_err(|e| format!("Failed to update stock: {e}"))?;
        }
        None => {
            let new = msingredient::ActiveModel {
                ingredient_id: Set(payload.ingredient_id),
                stock: Set(payload.quantity),
                branch_id: Set(payload.branch_id),
                name: Set("".to_string()),
            };

            new.insert(&state.database)
                .await
                .map_err(|e| format!("Failed to insert stock: {e}"))?;
        }
    }

    let staff_credentials = msbranchstaff::Entity::find()
        .filter(msbranchstaff::Column::BranchId.eq(payload.branch_id))
        .all(&state.database)
        .await
        .map_err(|e| format!("Failed to get staff credential: {e}"))?;

    for staff in staff_credentials {
        let chef_user = msuser::Entity::find()
            .filter(msuser::Column::Credential.eq(staff.staff_credential))
            .filter(msuser::Column::Role.eq("chef"))
            .one(&state.database)
            .await
            .map_err(|e| format!("Failed to query msuser: {e}"))?;

        if let Some(chef) = chef_user {
            let notif = msnotification::ActiveModel {
                user_id: Set(chef.userid),
                message: Set("Stock updated by supplier. Ingredient restocked.".to_string()),
                ..Default::default()
            };

            notif
                .insert(&state.database)
                .await
                .map_err(|e| format!("Failed to insert notification: {e}"))?;

            break;
        }
    }

    Ok(true)
}

#[tauri::command]
pub async fn get_seller_ingredients(
    state: State<'_, AppState>,
) -> Result<ApiResponse<Vec<msselleringredient::Model>>, String> {
    let data = msselleringredient::Entity::find()
        .all(&state.database)
        .await
        .map_err(|e| format!("Failed to get seller ingredients: {e}"))?;

    Ok(ApiResponse::success(data))
}
