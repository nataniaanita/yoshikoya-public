use crate::controller::cache::{fetch_from_cache, remove_from_cache, save_to_cache};
use crate::entity::msuser;
use crate::spec::{
    email_unique_spec::EmailUniqueSpec, password_spec::PasswordMinLengthSpec, Specification,
};
use crate::{state::AppState, ApiResponse};
use bcrypt::{hash, verify, DEFAULT_COST};
use sea_orm::{ActiveModelTrait, ColumnTrait, EntityTrait, QueryFilter, Set};
use tauri::State;

#[tauri::command]
pub async fn login_user(
    state: State<'_, AppState>,
    credential: String,
    password: String,
    role: String,
) -> Result<ApiResponse<msuser::Model>, String> {
    println!("[login_user] invoked!");
    let cache_key = format!("user_credential_{}", credential);

    if let Some(cached_user) =
        fetch_from_cache::<msuser::Model>(&state.redis_pool, &cache_key).await
    {
        let is_password_correct = verify(&password, &cached_user.password).unwrap_or(false);
        let is_valid_role = match role.as_str() {
            "customer" => cached_user.role == "customer",
            "staff" => cached_user.role != "customer",
            _ => false,
        };
        if is_password_correct && is_valid_role {
            return Ok(ApiResponse::success(cached_user));
        } else {
            return Ok(ApiResponse::error("Wrong credentials.".into()));
        }
    }

    let user = msuser::Entity::find()
        .filter(msuser::Column::Credential.eq(credential.clone()))
        .one(&state.database)
        .await
        .map_err(|e| format!("DB error: {}", e))?;

    if let Some(user) = user {
        let is_password_correct = verify(&password, &user.password).unwrap_or(false);
        let is_valid_role = match role.as_str() {
            "customer" => user.role == "customer",
            "staff" => user.role != "customer",
            _ => false,
        };

        if is_password_correct && is_valid_role {
            save_to_cache(&state.redis_pool, &cache_key, &user, 300).await;
            Ok(ApiResponse::success(user))
        } else {
            Ok(ApiResponse::error("Wrong credentials.".into()))
        }
    } else {
        Ok(ApiResponse::error("User not found.".into()))
    }
}

#[tauri::command]
pub async fn register_user(
    state: State<'_, AppState>,
    display_name: String,
    email: String,
    password: String,
    picture: Option<Vec<u8>>,
) -> Result<bool, String> {
    println!("[register_user] invoked!");

    let password_spec = PasswordMinLengthSpec { min_length: 8 };
    if !password_spec.is_satisfied_by(&password) {
        return Err("Password must be at least 8 characters long".into());
    }

    let email_spec = EmailUniqueSpec {
        db: &state.database,
    };

    if !email_spec.is_satisfied_by(&email).await {
        return Err("Email is already used.".into());
    }

    let hashed_password = hash(password, DEFAULT_COST).map_err(|err| {
        eprintln!("Hashing error: {:?}", err);
        "Failed to hash password".to_string()
    })?;

    let cache_key = format!("user_credential_{}", email);
    remove_from_cache(&state.redis_pool, &cache_key).await;

    let new_user = msuser::ActiveModel {
        name: Set(display_name.clone()),
        credential: Set(email.clone()),
        password: Set(hashed_password.clone()),
        role: Set("customer".to_string()),
        profilepicture: Set(picture),
        ..Default::default()
    };

    match new_user.insert(&state.database).await {
        Ok(model) => {
            save_to_cache(&state.redis_pool, &cache_key, &model, 300).await;
            Ok(true)
        }
        Err(err) => {
            eprintln!("Register error: {:?}", err);
            Err("Failed to register user".into())
        }
    }
}
