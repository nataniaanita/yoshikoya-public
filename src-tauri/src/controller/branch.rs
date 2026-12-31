use crate::entity::{msbranch, msbranchhours};
use crate::state::AppState;
use crate::ApiResponse;
use sea_orm::{ActiveModelTrait, EntityTrait, IntoActiveModel, Set, TransactionTrait, QueryOrder, ColumnTrait, QueryFilter};
use tauri::State;
use sea_orm::prelude::Time;
use serde::{Deserialize, Serialize};
use chrono::{NaiveTime, Timelike};

#[derive(Debug, Deserialize, Serialize)]
pub struct BranchHourInput {
    pub day_of_week: String,
    pub open_time: String,  
    pub close_time: String, 
    pub is_closed: bool,
}

#[derive(Debug, Serialize)]
pub struct BranchWithHours {
    pub branch: msbranch::Model,
    pub hours: Vec<msbranchhours::Model>,
}

#[tauri::command]
pub async fn get_all_branches(
    state: State<'_, AppState>,
) -> Result<ApiResponse<Vec<msbranch::Model>>, String> {
    let db = &state.database;
    let branches = msbranch::Entity::find()
        .all(db)
        .await
        .map_err(|e| format!("Error while fetching branches: {}", e))?;
    Ok(ApiResponse::success(branches))
}

fn parse_time(time_str: &str) -> Result<NaiveTime, String> {
    let parts: Vec<&str> = time_str.split(':').collect();
    if parts.len() != 2 {
        return Err("Invalid time format. Expected HH:MM".to_string());
    }
    
    let hour: u32 = parts[0].parse().map_err(|_| "Invalid hour".to_string())?;
    let minute: u32 = parts[1].parse().map_err(|_| "Invalid minute".to_string())?;
    
    if hour > 23 {
        return Err("Hour must be between 0-23".to_string());
    }
    if minute > 59 {
        return Err("Minute must be between 0-59".to_string());
    }
    
    NaiveTime::from_hms_opt(hour, minute, 0)
        .ok_or_else(|| "Invalid time".to_string())
}

#[tauri::command]
pub async fn create_branch(
    state: State<'_, AppState>,
    name: String,
    hours: Vec<BranchHourInput>,
) -> Result<ApiResponse<BranchWithHours>, String> {
    let db = &state.database;
    
    let txn = db.begin().await.map_err(|e| format!("Failed to start transaction: {}", e))?;
    
    let new_branch = msbranch::ActiveModel {
        name: Set(name),
        status: Set("active".to_string()),
        ..Default::default()
    };
    
    let branch_result = new_branch
        .insert(&txn)
        .await
        .map_err(|e| format!("Failed to insert branch: {}", e))?;
    
    let branch_id = branch_result.branch_id;
    
    let mut branch_hours = Vec::new();
    
    for hour_input in hours {
        let open_time = if hour_input.is_closed {
            Time::from_hms(0, 0, 0)
        } else {
            Time::from_hms(
                parse_time(&hour_input.open_time)?.hour(),
                parse_time(&hour_input.open_time)?.minute(),
                0,
            )
        };
        
        let close_time = if hour_input.is_closed {
            Time::from_hms(0, 0, 0)
        } else {
            Time::from_hms(
                parse_time(&hour_input.close_time)?.hour(),
                parse_time(&hour_input.close_time)?.minute(),
                0,
            )
        };
        
        let branch_hour = msbranchhours::ActiveModel {
            branch_id: Set(branch_id),
            day_of_week: Set(hour_input.day_of_week),
            open_time: Set(open_time),
            close_time: Set(close_time),
            is_closed: Set(hour_input.is_closed),
            ..Default::default()
        };
        
        let branch_hour_result = branch_hour
            .insert(&txn)
            .await
            .map_err(|e| format!("Failed to insert branch hour: {}", e))?;
        
        branch_hours.push(branch_hour_result);
    }
    
    txn.commit().await.map_err(|e| format!("Failed to commit transaction: {}", e))?;
    
    let response = BranchWithHours {
        branch: branch_result,
        hours: branch_hours,
    };
    
    Ok(ApiResponse::success(response))
}

#[tauri::command]
pub async fn close_branch(
    state: State<'_, AppState>,
    branch_id: i32,
) -> Result<ApiResponse<()>, String> {
    let db = &state.database;
    let branch = msbranch::Entity::find_by_id(branch_id)
        .one(db)
        .await
        .map_err(|e| format!("Failed to find branch: {}", e))?;

    if let Some(model) = branch {
        let mut active = model.into_active_model();
        active.status = Set("closed".to_string());
        active
            .update(db)
            .await
            .map_err(|e| format!("Failed to close branch: {}", e))?;
    } else {
        return Err("Branch not found".to_string());
    }

    Ok(ApiResponse::success(()))
}

#[tauri::command]
pub async fn get_branch_with_hours(
    state: State<'_, AppState>,
    branch_id: i32,
) -> Result<ApiResponse<BranchWithHours>, String> {
    let db = &state.database;
    
    let branch = msbranch::Entity::find_by_id(branch_id)
        .one(db)
        .await
        .map_err(|e| format!("Failed to find branch: {}", e))?
        .ok_or("Branch not found".to_string())?;
    
    let hours = msbranchhours::Entity::find()
        .filter(msbranchhours::Column::BranchId.eq(branch_id))
        .order_by_asc(msbranchhours::Column::DayOfWeek)
        .all(db)
        .await
        .map_err(|e| format!("Failed to find branch hours: {}", e))?;
    
    let response = BranchWithHours {
        branch,
        hours,
    };
    
    Ok(ApiResponse::success(response))
}

#[tauri::command]
pub async fn update_branch_hours(
    state: State<'_, AppState>,
    branch_id: i32,
    hours: Vec<BranchHourInput>,
) -> Result<ApiResponse<Vec<msbranchhours::Model>>, String> {
    let db = &state.database;
    
    let branch_exists = msbranch::Entity::find_by_id(branch_id)
        .one(db)
        .await
        .map_err(|e| format!("Failed to check branch: {}", e))?
        .is_some();
    
    if !branch_exists {
        return Err("Branch not found".to_string());
    }
    
    let txn = db.begin().await.map_err(|e| format!("Failed to start transaction: {}", e))?;
    
    msbranchhours::Entity::delete_many()
        .filter(msbranchhours::Column::BranchId.eq(branch_id))
        .exec(&txn)
        .await
        .map_err(|e| format!("Failed to delete existing hours: {}", e))?;
    
    let mut branch_hours = Vec::new();
    
    for hour_input in hours {
        let open_time = if hour_input.is_closed {
            Time::from_hms(0, 0, 0)
        } else {
            Time::from_hms(
                parse_time(&hour_input.open_time)?.hour(),
                parse_time(&hour_input.open_time)?.minute(),
                0,
            )
        };
        
        let close_time = if hour_input.is_closed {
            Time::from_hms(0, 0, 0)
        } else {
            Time::from_hms(
                parse_time(&hour_input.close_time)?.hour(),
                parse_time(&hour_input.close_time)?.minute(),
                0,
            )
        };
        
        let branch_hour = msbranchhours::ActiveModel {
            branch_id: Set(branch_id),
            day_of_week: Set(hour_input.day_of_week),
            open_time: Set(open_time),
            close_time: Set(close_time),
            is_closed: Set(hour_input.is_closed),
            ..Default::default()
        };
        
        let branch_hour_result = branch_hour
            .insert(&txn)
            .await
            .map_err(|e| format!("Failed to insert branch hour: {}", e))?;
        
        branch_hours.push(branch_hour_result);
    }
    
    txn.commit().await.map_err(|e| format!("Failed to commit transaction: {}", e))?;
    
    Ok(ApiResponse::success(branch_hours))
}