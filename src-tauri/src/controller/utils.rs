use crate::entity::{msbranchstaff, msuser};
use sea_orm::{ColumnTrait, DatabaseConnection, EntityTrait, QueryFilter};

pub async fn is_hr_or_ceo(db: &DatabaseConnection, user_id: i32) -> Result<bool, String> {
    let user = msuser::Entity::find_by_id(user_id)
        .one(db)
        .await
        .map_err(|e| e.to_string())?
        .ok_or("User not found".to_string())?;

    Ok(user.role == "ceo"
        || user.role == "corporate hr officer"
        || user.role == "branch hr officer")
}

pub async fn has_branch_access(
    db: &DatabaseConnection,
    user_id: i32,
    branch_id: i32,
) -> Result<bool, String> {
    let user = msuser::Entity::find_by_id(user_id)
        .one(db)
        .await
        .map_err(|e| e.to_string())?
        .ok_or("User not found".to_string())?;

    if user.role == "ceo" || user.role == "corporate hr officer" {
        return Ok(true);
    }

    let staff_credential = user.credential.clone();

    if user.role == "branch hr officer" {
        let branch_staff = msbranchstaff::Entity::find()
            .filter(msbranchstaff::Column::StaffCredential.eq(staff_credential))
            .filter(msbranchstaff::Column::BranchId.eq(branch_id))
            .one(db)
            .await
            .map_err(|e| e.to_string())?;

        return Ok(branch_staff.is_some());
    }

    Ok(false)
}
