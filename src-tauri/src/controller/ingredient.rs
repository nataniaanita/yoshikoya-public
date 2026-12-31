use crate::entity::msingredient;
use crate::state::AppState;
use crate::ApiResponse;
use sea_orm::EntityTrait;
use tauri::State;

#[tauri::command]
pub async fn get_ingredient_list(
    state: State<'_, AppState>,
) -> Result<ApiResponse<Vec<msingredient::Model>>, String> {
    let list = msingredient::Entity::find()
        .all(&state.database)
        .await
        .map_err(|e| format!("database error: {}", e))?;

    Ok(ApiResponse::success(list))
}
