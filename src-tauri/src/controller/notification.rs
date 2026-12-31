use crate::entity::msnotification;
use crate::state::AppState;
use crate::ApiResponse;
use sea_orm::{ActiveModelTrait, ColumnTrait, EntityTrait, QueryFilter, QueryOrder, Set};
use serde::{Deserialize};
use tauri::State;
use super::cache::{fetch_from_cache, remove_from_cache, save_to_cache}; 

#[derive(Deserialize)]
pub struct NotificationRequest {
    pub user_id: i32,
    pub message: String,
}

#[tauri::command]
pub async fn send_notification(
    state: State<'_, AppState>,
    payload: NotificationRequest,
) -> Result<bool, String> {
    let db = &state.database;
    let redis_pool = &state.redis_pool;

    if payload.message.trim().is_empty() {
        return Err("Message cannot be empty".to_string());
    }

    let new_notif = msnotification::ActiveModel {
        user_id: Set(payload.user_id),
        message: Set(payload.message),
        is_read: Set(Some(false)),
        created_at: Set(None),
        ..Default::default()
    };

    new_notif
        .insert(db)
        .await
        .map_err(|e| format!("Failed to insert notification: {:?}", e))?;

    let cache_key = format!("notifications:{}", payload.user_id);
    remove_from_cache(redis_pool, &cache_key).await;

    Ok(true)
}

#[tauri::command]
pub async fn get_notifications(
    state: State<'_, AppState>,
    user_id: i32,
) -> Result<ApiResponse<Vec<msnotification::Model>>, String> {
    let db = &state.database;
    let redis_pool = &state.redis_pool;

    let cache_key = format!("notifications:{}", user_id);
    let cached_notifications: Option<Vec<msnotification::Model>> = fetch_from_cache(redis_pool, &cache_key).await;

    if let Some(notifications) = cached_notifications {
        return Ok(ApiResponse::success(notifications));
    }

    let list = msnotification::Entity::find()
        .filter(msnotification::Column::UserId.eq(user_id))
        .order_by_desc(msnotification::Column::CreatedAt)
        .all(db)
        .await
        .map_err(|e| format!("Failed to fetch notifications: {:?}", e))?;

    save_to_cache(redis_pool, &cache_key, &list, 300).await;

    Ok(ApiResponse::success(list))
}

#[tauri::command]
pub async fn mark_notification_as_read(
    state: State<'_, AppState>,
    notification_id: i32,
) -> Result<bool, String> {
    let db = &state.database;
    let redis_pool = &state.redis_pool;

    let notif = msnotification::Entity::find_by_id(notification_id)
        .one(db)
        .await
        .map_err(|e| format!("Failed to find notification: {:?}", e))?
        .ok_or("Notification not found")?;
    
    let user_id = notif.user_id;

    let mut active = msnotification::ActiveModel::from(notif);
    active.is_read = Set(Some(true));

    active
        .update(db)
        .await
        .map_err(|e| format!("Failed to update notification: {:?}", e))?;

    let cache_key = format!("notifications:{}", user_id);
    remove_from_cache(redis_pool, &cache_key).await;

    Ok(true)
}