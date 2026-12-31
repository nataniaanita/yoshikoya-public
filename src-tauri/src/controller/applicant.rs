use super::notification::send_notification;
use super::utils::{has_branch_access, is_hr_or_ceo};
use crate::controller::notification::NotificationRequest;
use crate::entity::{msapplication, msbranch, msbranchstaff, msjob, msuser};
use crate::state::AppState;
use bcrypt::{hash, DEFAULT_COST};
use rand::distributions::Alphanumeric;
use rand::{thread_rng, Rng};
use sea_orm::ActiveValue::NotSet;
use sea_orm::{
    sea_query::{Expr, IntoCondition},
    ActiveModelTrait, ColumnTrait, EntityTrait, LoaderTrait, PaginatorTrait, QueryFilter,
    QueryOrder, QuerySelect, Set, TransactionTrait,
};
use serde::{Deserialize, Serialize};

#[derive(Debug, Serialize, Deserialize)]
pub struct ApplicationCreatePayload {
    pub job_id: i32,
    pub user_id: i32,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct ApplicationResponse {
    pub applicationid: i32,
    pub jobid: i32,
    pub job_position: String,
    pub userid: i32,
    pub user_name: String,
    pub status: String,
    pub submittedat: String,
    pub branchid: Option<i32>,
    pub branch_name: Option<String>,
}

#[tauri::command]
pub async fn apply_for_job(
    state: tauri::State<'_, AppState>,
    user_id: i32,
    job_id: i32,
) -> Result<serde_json::Value, String> {
    let db = &state.database;

    let job = msjob::Entity::find_by_id(job_id)
        .one(db)
        .await
        .map_err(|e| e.to_string())?
        .ok_or("Job not found".to_string())?;

    if !job.isactive {
        return Err("This job posting is no longer active".to_string());
    }

    let existing_application = msapplication::Entity::find()
        .filter(msapplication::Column::Jobid.eq(job_id))
        .filter(msapplication::Column::Userid.eq(user_id))
        .one(db)
        .await
        .map_err(|e| e.to_string())?;

    if existing_application.is_some() {
        return Err("You have already applied for this job".to_string());
    }

    let application = msapplication::ActiveModel {
        applicationid: NotSet,
        jobid: Set(job_id),
        userid: Set(user_id),
        status: Set("PENDING".to_string()),
        submittedat: Set(chrono::Utc::now().naive_utc()),
        branchid: Set(job.branchid),
    };

    let app_result = application.insert(db).await.map_err(|e| e.to_string())?;

    Ok(serde_json::json!({
        "status": "success",
        "data": {
            "applicationid": app_result.applicationid,
            "jobid": app_result.jobid,
            "userid": app_result.userid,
            "status": app_result.status,
            "submittedat": app_result.submittedat.to_string(),
            "branchid": app_result.branchid,
        }
    }))
}

#[tauri::command]
pub async fn get_applications(
    state: tauri::State<'_, AppState>,
    user_id: i32,
) -> Result<serde_json::Value, String> {
    let db = &state.database;

    let user = msuser::Entity::find_by_id(user_id)
        .one(db)
        .await
        .map_err(|e| e.to_string())?
        .ok_or("User not found".to_string())?;

    let is_hr_or_ceo = user.role == "ceo"
        || user.role == "corporate hr officer"
        || user.role == "branch hr officer";

    let mut applications_query = msapplication::Entity::find();

    if is_hr_or_ceo {
        if user.role == "branch hr officer" {
            let staff_branches = msbranchstaff::Entity::find()
                .filter(msbranchstaff::Column::StaffCredential.eq(user.credential.clone()))
                .all(db)
                .await
                .map_err(|e| e.to_string())?;

            let branch_ids: Vec<i32> = staff_branches.iter().map(|b| b.branch_id).collect();

            if !branch_ids.is_empty() {
                applications_query =
                    applications_query.filter(msapplication::Column::Branchid.is_in(branch_ids));
            } else {
                return Ok(serde_json::json!({
                    "status": "success",
                    "data": []
                }));
            }
        }
    } else {
        applications_query = applications_query.filter(msapplication::Column::Userid.eq(user_id));
    }

    applications_query = applications_query.order_by_desc(msapplication::Column::Submittedat);

    let applications = applications_query
        .all(db)
        .await
        .map_err(|e| e.to_string())?;

    let jobs = applications
        .load_one(msjob::Entity, db)
        .await
        .map_err(|e| e.to_string())?;
    let users = applications
        .load_one(msuser::Entity, db)
        .await
        .map_err(|e| e.to_string())?;
    let branches = applications
        .load_one(msbranch::Entity, db)
        .await
        .map_err(|e| e.to_string())?;

    let mut application_responses = Vec::new();

    for (i, app) in applications.into_iter().enumerate() {
        let job_opt = jobs[i].clone();
        let user_opt = users[i].clone();
        let branch_opt = branches[i].clone();

        if let (Some(job_data), Some(user_data)) = (job_opt, user_opt) {
            application_responses.push(ApplicationResponse {
                applicationid: app.applicationid,
                jobid: app.jobid,
                job_position: job_data.position.clone(),
                userid: app.userid,
                user_name: user_data.name.clone(),
                status: app.status.clone(),
                submittedat: app.submittedat.to_string(),
                branchid: app.branchid,
                branch_name: branch_opt
                    .map(|branch| branch.name.clone())
                    .or(Some("Corporate".to_string())),
            });
        }
    }

    Ok(serde_json::json!({
        "status": "success",
        "data": application_responses
    }))
}

#[tauri::command]
pub async fn update_application_status(
    state: tauri::State<'_, AppState>,
    user_id: i32,
    application_id: i32,
    new_status: String,
) -> Result<serde_json::Value, String> {
    let db = &state.database;

    if !is_hr_or_ceo(db, user_id).await? {
        return Err(
            "Unauthorized: Only HR Officers and CEO can update application status".to_string(),
        );
    }

    let application = msapplication::Entity::find_by_id(application_id)
        .one(db)
        .await
        .map_err(|e| e.to_string())?
        .ok_or("Application not found".to_string())?;

    if let Some(branch_id) = application.branchid {
        if !has_branch_access(db, user_id, branch_id).await? {
            return Err("Unauthorized: You don't have access to this branch".to_string());
        }
    }

    if !["PENDING", "ACCEPTED", "REJECTED"].contains(&new_status.as_str()) {
        return Err("Invalid status value".to_string());
    }

    let txn = db.begin().await.map_err(|e| e.to_string())?;

    let mut application_model: msapplication::ActiveModel = application.into();
    application_model.status = Set(new_status.clone());

    let updated_application = application_model
        .update(&txn)
        .await
        .map_err(|e| e.to_string())?;

    if new_status == "ACCEPTED" {
        let other_applications = msapplication::Entity::find()
            .filter(msapplication::Column::Userid.eq(updated_application.userid))
            .filter(msapplication::Column::Applicationid.ne(application_id))
            .filter(msapplication::Column::Status.eq("PENDING"))
            .all(&txn)
            .await
            .map_err(|e| e.to_string())?;

        for other_app in other_applications {
            let mut other_app_model: msapplication::ActiveModel = other_app.into();
            other_app_model.status = Set("REJECTED".to_string());
            other_app_model.update(&txn).await.map_err(|e| e.to_string())?;
        }

        let job = msjob::Entity::find_by_id(updated_application.jobid)
            .one(&txn)
            .await
            .map_err(|e| e.to_string())?
            .ok_or("Job not found".to_string())?;

        let applicant_user = msuser::Entity::find_by_id(updated_application.userid)
            .one(&txn)
            .await
            .map_err(|e| e.to_string())?
            .ok_or("User not found".to_string())?;

        let staff_count = msuser::Entity::find()
            .filter(msuser::Column::Role.ne("customer"))
            .count(&txn)
            .await
            .map_err(|e| e.to_string())?;
        let staff_code = format!("ST{:03}", 10 + staff_count);

        let existing = msuser::Entity::find()
            .filter(msuser::Column::Credential.eq(staff_code.clone()))
            .one(&txn)
            .await
            .map_err(|e| e.to_string())?;
        if existing.is_some() {
            return Err("Staff code already exists".to_string());
        }

        let password: String = thread_rng()
            .sample_iter(&Alphanumeric)
            .take(10)
            .map(char::from)
            .collect();
        let hashed_password = hash(&password, DEFAULT_COST).map_err(|e| e.to_string())?;

        let new_staff_user = msuser::ActiveModel {
            name: Set(applicant_user.name.clone()),
            credential: Set(staff_code.clone()),
            password: Set(hashed_password.clone()),
            role: Set(job.position.clone()),
            profilepicture: Set(None),
            ..Default::default()
        };
        let new_staff_user = new_staff_user.insert(&txn).await.map_err(|e| e.to_string())?;

        if [
            "chef",
            "waiter",
            "cashier",
            "delivery personnel",
            "supplier",
            "branch hr officer",
            "branch manager",
            "branch marketing staff",
            "branch operational staff",
        ]
        .contains(&job.position.to_lowercase().as_str())
            && job.branchid.is_some()
        {
            let branch_staff = msbranchstaff::ActiveModel {
                branch_id: Set(job.branchid.unwrap()),
                staff_credential: Set(staff_code.clone()),
            };
            branch_staff.insert(&txn).await.map_err(|e| e.to_string())?;
        }

        let message = format!(
            "Your application has been accepted. Your staff code is {} and your password is {}.",
            staff_code, password
        );
        send_notification(
            state,
            NotificationRequest {
                user_id: updated_application.userid,
                message,
            },
        )
        .await?;
    }

    txn.commit().await.map_err(|e| e.to_string())?;

    Ok(serde_json::json!({
        "status": "success",
        "data": {
            "applicationid": updated_application.applicationid,
            "jobid": updated_application.jobid,
            "userid": updated_application.userid,
            "status": updated_application.status,
            "submittedat": updated_application.submittedat.to_string(),
            "branchid": updated_application.branchid,
        }
    }))
}

#[tauri::command]
pub async fn approve_applicant(
    state: tauri::State<'_, AppState>,
    user_id: i32,
    application_id: i32,
) -> Result<serde_json::Value, String> {
    update_application_status(state, user_id, application_id, "ACCEPTED".to_string()).await
}

#[tauri::command]
pub async fn reject_applicant(
    state: tauri::State<'_, AppState>,
    user_id: i32,
    application_id: i32,
) -> Result<serde_json::Value, String> {
    update_application_status(state, user_id, application_id, "REJECTED".to_string()).await
}

#[tauri::command]
pub async fn get_user_applications(
    state: tauri::State<'_, AppState>,
    user_id: i32,
) -> Result<Vec<serde_json::Value>, String> {
    let db = &state.database;

    let apps = msapplication::Entity::find()
        .filter(msapplication::Column::Userid.eq(user_id))
        .all(db)
        .await
        .map_err(|e| e.to_string())?;

    let result = apps
        .into_iter()
        .map(|app| serde_json::json!({
            "applicationid": app.applicationid,
            "jobid": app.jobid,
            "status": app.status,
            "submittedat": app.submittedat.to_string(),
            "branchid": app.branchid,
        }))
        .collect();

    Ok(result)
}