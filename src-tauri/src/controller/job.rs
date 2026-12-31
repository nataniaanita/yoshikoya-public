use super::utils::{has_branch_access, is_hr_or_ceo};
use crate::entity::{msapplication, msbranch, msbranchstaff, msjob, msuser};
use crate::AppState;
use sea_orm::ActiveValue::NotSet;
use sea_orm::{
    ActiveModelTrait, ColumnTrait, DatabaseConnection, EntityTrait, QueryFilter, QueryOrder, Set,
    TransactionTrait,
};
use serde::{Deserialize, Serialize};

#[derive(Debug, Serialize, Deserialize)]
pub struct JobCreatePayload {
    pub position: String,
    pub description: String,
    pub branch_id: Option<i32>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct JobResponse {
    pub jobid: i32,
    pub position: String,
    pub description: String,
    pub branchid: Option<i32>,
    pub branch_name: Option<String>,
    pub createdat: String,
    pub isactive: bool,
}

#[tauri::command]
pub async fn create_job(
    state: tauri::State<'_, AppState>,
    user_id: i32,
    job_data: JobCreatePayload,
) -> Result<serde_json::Value, String> {
    let db = &state.database;

    if !is_hr_or_ceo(db, user_id).await? {
        return Err("Unauthorized: Only HR Officers and CEO can create job postings".to_string());
    }

    if let Some(branch_id) = job_data.branch_id {
        if !has_branch_access(db, user_id, branch_id).await? {
            return Err("Unauthorized: You don't have access to this branch".to_string());
        }
    }

    let job = msjob::ActiveModel {
        jobid: NotSet,
        position: Set(job_data.position),
        description: Set(job_data.description),
        branchid: Set(job_data.branch_id),
        createdat: Set(chrono::Utc::now().naive_utc()),
        isactive: Set(true),
    };

    let job_result = job.insert(db).await.map_err(|e| e.to_string())?;

    Ok(serde_json::json!({
        "status": "success",
        "data": {
            "jobid": job_result.jobid,
            "position": job_result.position,
            "description": job_result.description,
            "branchid": job_result.branchid,
            "createdat": job_result.createdat.to_string(),
            "isactive": job_result.isactive,
        }
    }))
}

#[tauri::command]
pub async fn get_all_jobs(
    state: tauri::State<'_, AppState>,
    user_id: Option<i32>,
) -> Result<serde_json::Value, String> {
    let db = &state.database;

    let mut jobs_query = msjob::Entity::find()
        .filter(msjob::Column::Isactive.eq(true))
        .order_by_desc(msjob::Column::Createdat);

    if let Some(uid) = user_id {
        let user = msuser::Entity::find_by_id(uid)
            .one(db)
            .await
            .map_err(|e| e.to_string())?;

        if let Some(user_data) = user {
            if user_data.role == "branch hr officer" {
                let staff_branches = msbranchstaff::Entity::find()
                    .filter(msbranchstaff::Column::StaffCredential.eq(user_data.credential.clone()))
                    .all(db)
                    .await
                    .map_err(|e| e.to_string())?;

                let branch_ids: Vec<i32> = staff_branches.iter().map(|b| b.branch_id).collect();

                if !branch_ids.is_empty() {
                    jobs_query = jobs_query.filter(msjob::Column::Branchid.is_in(branch_ids));
                } else {
                    return Ok(serde_json::json!({
                        "status": "success",
                        "data": []
                    }));
                }
            }
        }
    }

    let jobs_with_branches = jobs_query
        .find_also_related(msbranch::Entity)
        .all(db)
        .await
        .map_err(|e| e.to_string())?;

    let mut job_responses = Vec::new();

    for (job, branch) in jobs_with_branches {
        job_responses.push(JobResponse {
            jobid: job.jobid,
            position: job.position,
            description: job.description,
            branchid: job.branchid,
            branch_name: branch.map(|b| b.name),
            createdat: job.createdat.to_string(),
            isactive: job.isactive,
        });
    }

    Ok(serde_json::json!({
        "status": "success",
        "data": job_responses
    }))
}

#[tauri::command]
pub async fn delete_job(
    state: tauri::State<'_, AppState>,
    user_id: i32,
    job_id: i32,
) -> Result<serde_json::Value, String> {
    let db = &state.database;

    if !is_hr_or_ceo(db, user_id).await? {
        return Err("Unauthorized: Only HR Officers and CEO can delete job postings".to_string());
    }

    let job = msjob::Entity::find_by_id(job_id)
        .one(db)
        .await
        .map_err(|e| e.to_string())?
        .ok_or("Job not found".to_string())?;

    if let Some(branch_id) = job.branchid {
        if !has_branch_access(db, user_id, branch_id).await? {
            return Err("Unauthorized: You don't have access to this branch".to_string());
        }
    }

    let txn = db.begin().await.map_err(|e| e.to_string())?;

    let mut job_model: msjob::ActiveModel = job.into();
    job_model.isactive = Set(false);

    job_model.update(&txn).await.map_err(|e| e.to_string())?;

    let applications = msapplication::Entity::find()
        .filter(msapplication::Column::Jobid.eq(job_id))
        .filter(msapplication::Column::Status.eq("PENDING"))
        .all(&txn)
        .await
        .map_err(|e| e.to_string())?;

    for app in applications {
        let mut app_model: msapplication::ActiveModel = app.into();
        app_model.status = Set("REJECTED".to_string());
        app_model.update(&txn).await.map_err(|e| e.to_string())?;
    }

    txn.commit().await.map_err(|e| e.to_string())?;

    Ok(serde_json::json!({
        "status": "success",
        "message": "Job deleted successfully"
    }))
}
