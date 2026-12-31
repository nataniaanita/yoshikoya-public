use tauri::State;
use sea_orm::{EntityTrait, QueryFilter, ColumnTrait, RelationTrait, JoinType, Set, ActiveModelTrait};
use serde::{Serialize, Deserialize};
use crate::entity::{msuser, msbranchstaff, mstransactionitem};
use crate::AppState;

#[derive(Serialize)]
pub struct Employee {
    pub userid: i32,
    pub name: String,
    pub credential: String,
    pub role: String,
    pub branch_id: Option<i32>,
}

#[derive(Deserialize)]
pub struct UserContext {
    pub role: String,
    pub credential: String,
}

#[derive(Deserialize)]
pub struct ReassignRequest {
    pub target_credential: String,
    pub new_role: String,
}

#[derive(Serialize)]
pub struct ReassignResponse {
    pub success: bool,
    pub message: String,
}

#[tauri::command]
pub async fn get_employee_list(
    state: State<'_, AppState>,
    user_context: UserContext,
) -> Result<Vec<Employee>, String> {
    let db = &state.database;

    let is_authorized = match user_context.role.to_lowercase().as_str() {
        "ceo" | "corporate hr officer" | "branch hr officer" => true,
        _ => false,
    };

    if !is_authorized {
        return Err("Unauthorized role".to_string());
    }

    let employees = if user_context.role.to_lowercase() == "branch hr officer" {
        let branch_staff = msbranchstaff::Entity::find()
            .filter(msbranchstaff::Column::StaffCredential.eq(&user_context.credential))
            .one(db)
            .await
            .map_err(|e| e.to_string())?;

        if let Some(branch_staff) = branch_staff {
            let branch_id = branch_staff.branch_id;

            let staff_credentials = msbranchstaff::Entity::find()
                .filter(msbranchstaff::Column::BranchId.eq(branch_id))
                .all(db)
                .await
                .map_err(|e| e.to_string())?;

            let staff_credential_vec: Vec<String> = staff_credentials
                .into_iter()
                .map(|bs| bs.staff_credential)
                .collect();

            msuser::Entity::find()
                .filter(msuser::Column::Credential.starts_with("ST"))
                .filter(msuser::Column::Credential.is_in(staff_credential_vec))
                .all(db)
                .await
                .map_err(|e| e.to_string())?
        } else {
            return Err("Branch HR Officer not assigned to any branch".to_string());
        }
    } else {
        msuser::Entity::find()
            .filter(msuser::Column::Credential.starts_with("ST"))
            .all(db)
            .await
            .map_err(|e| e.to_string())?
    };

    let mut employee_list = Vec::new();
    for user in employees {
        let branch_staff = msbranchstaff::Entity::find()
            .filter(msbranchstaff::Column::StaffCredential.eq(&user.credential))
            .one(db)
            .await
            .map_err(|e| e.to_string())?;

        employee_list.push(Employee {
            userid: user.userid,
            name: user.name,
            credential: user.credential,
            role: user.role,
            branch_id: branch_staff.map(|bs| bs.branch_id),
        });
    }

    Ok(employee_list)
}

#[tauri::command]
pub async fn reassign_employee(
    state: State<'_, AppState>,
    user_context: UserContext,
    reassign_request: ReassignRequest,
) -> Result<ReassignResponse, String> {
    let db = &state.database;

    let is_authorized = match user_context.role.to_lowercase().as_str() {
        "ceo" | "corporate hr officer" | "branch hr officer" => true,
        _ => false,
    };

    if !is_authorized {
        return Err("Unauthorized role".to_string());
    }

    let target_user = msuser::Entity::find()
        .filter(msuser::Column::Credential.eq(reassign_request.target_credential))
        .one(db)
        .await
        .map_err(|e| e.to_string())?
        .ok_or("Employee not found".to_string())?;

    let role_hierarchy = vec![
        ("ceo", 3),
        ("corporate hr officer", 2),
        ("branch hr officer", 1),
        ("branch manager", 1),
        ("branch marketing staff", 0),
        ("branch operational staff", 0),
        ("chef", 0),
        ("waiter", 0),
        ("cashier", 0),
        ("delivery personnel", 0),
        ("supplier", 0),
    ];

    let user_level = role_hierarchy.iter().find(|(r, _)| r == &user_context.role.to_lowercase()).map(|(_, l)| *l).unwrap_or(0);
    let target_level = role_hierarchy.iter().find(|(r, _)| r == &target_user.role.to_lowercase()).map(|(_, l)| *l).unwrap_or(0);
    let new_level = role_hierarchy.iter().find(|(r, _)| r == &reassign_request.new_role.to_lowercase()).map(|(_, l)| *l).unwrap_or(0);

    if user_level <= target_level && user_context.role.to_lowercase() != "ceo" {
        return Err("Cannot reassign employee with equal or higher role".to_string());
    }
    if new_level > user_level && user_context.role.to_lowercase() != "ceo" {
        return Err("Cannot promote to a higher role".to_string());
    }

    let is_working = mstransactionitem::Entity::find()
        .filter(
            mstransactionitem::Column::ChefId.eq(target_user.userid)
                .or(mstransactionitem::Column::WaiterId.eq(target_user.userid))
        )
        .filter(mstransactionitem::Column::Status.ne("Finished"))
        .filter(mstransactionitem::Column::Status.ne("Served"))
        .one(db)
        .await
        .map_err(|e| e.to_string())?
        .is_some();

    if is_working {
        return Err("Cannot reassign a working employee".to_string());
    }

    let mut user: msuser::ActiveModel = target_user.into();
    user.role = Set(reassign_request.new_role);
    user.update(db).await.map_err(|e| e.to_string())?;

    Ok(ReassignResponse {
        success: true,
        message: "Employee reassigned successfully".to_string(),
    })
}