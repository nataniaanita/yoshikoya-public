use crate::controller::cache::remove_from_cache;
use crate::entity::msuser;
use crate::{state::AppState, ApiResponse};
use bcrypt::{hash, verify, DEFAULT_COST};
use sea_orm::{ActiveModelTrait, ColumnTrait, EntityTrait, QueryFilter, Set};
use tauri::State;

#[tauri::command]
pub async fn change_password(
    state: State<'_, AppState>,
    credential: String,
    current_password: String,
    new_password: String,
) -> Result<ApiResponse<String>, String> {
    println!(
        "[change_password] Starting change_password for user: {}",
        credential
    );

    let user = msuser::Entity::find()
        .filter(msuser::Column::Credential.eq(credential.clone()))
        .one(&state.database)
        .await
        .map_err(|e| {
            eprintln!("[change_password] DB query error: {}", e);
            e.to_string()
        })?;

    if let Some(user_model) = user {
        if verify(&current_password, &user_model.password).unwrap_or(false) {
            let hashed_new = hash(new_password, DEFAULT_COST).map_err(|e| e.to_string())?;
            println!("Hashed password: {}", hashed_new);

            let mut active_model: msuser::ActiveModel = user_model.into();
            active_model.password = Set(hashed_new.clone());

            active_model
                .update(&state.database)
                .await
                .map_err(|e| e.to_string())?;

            let cache_key = format!("user_credential_{}", credential);
            remove_from_cache(&state.redis_pool, &cache_key).await;

            println!("Password successfully updated for: {}", credential);
            let success_message = "Password successfully updated".to_string();
            Ok(ApiResponse::success(success_message))
        } else {
            println!("Incorrect current password for: {}", credential);
            Err("Incorrect current password".to_string())
        }
    } else {
        println!("User not found: {}", credential);
        Err("User not found".to_string())
    }
}

#[tauri::command]
pub async fn get_user_profile(
    state: State<'_, AppState>,
    userid: i32,
) -> Result<ApiResponse<msuser::Model>, String> {
    let user = msuser::Entity::find_by_id(userid)
        .one(&state.database)
        .await
        .map_err(|e| format!("Database error: {}", e))?;

    match user {
        Some(u) => Ok(ApiResponse::success(u)),
        None => Err("User not found".to_string()),
    }
}

#[tauri::command]
pub async fn update_profile_picture(
    state: State<'_, AppState>,
    userid: i32,
    picture: Vec<u8>,
) -> Result<ApiResponse<String>, String> {
    let user = msuser::Entity::find_by_id(userid)
        .one(&state.database)
        .await
        .map_err(|e| format!("Database error: {}", e))?;

    if let Some(user) = user {
        let credential = user.credential.clone();

        let mut active = msuser::ActiveModel::from(user);
        active.profilepicture = Set(Some(picture));
        active
            .update(&state.database)
            .await
            .map_err(|e| format!("Failed to update picture: {}", e))?;

        let cache_key = format!("user_credential_{}", credential);
        remove_from_cache(&state.redis_pool, &cache_key).await;

        Ok(ApiResponse::success("Profile picture updated".to_string()))
    } else {
        Err("User not found".to_string())
    }
}
