mod controller;
mod entity;
mod spec;
mod state;
use crate::state::AppState;
use controller::applicant::*;
use controller::auth::*;
use controller::branch::*;
use controller::cart::*;
use controller::ingredient::*;
use controller::job::*;
use controller::menu::*;
use controller::notification::*;
use controller::profile::*;
use controller::supply::*;
use controller::transaction::*;
use controller::voucher::*;
use controller::employee::*;
use deadpool_redis::{Config as RedisConfig, Runtime};
use dotenv::dotenv;
use sea_orm::Database;
use serde::Serialize;
use std::env;
use tauri::Manager;

#[derive(Serialize)]
#[serde(tag = "status", rename_all = "lowercase")]
enum ApiResponse<T: Serialize> {
    Success { data: T, message: Option<String> },
    Error { data: Option<T>, message: String },
}

impl<T: Serialize> ApiResponse<T> {
    fn success(data: T) -> Self {
        ApiResponse::Success {
            data,
            message: None,
        }
    }

    fn error(message: String) -> Self {
        ApiResponse::Error {
            data: None,
            message,
        }
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .setup(|app| {
            dotenv().ok();

            let redis_url = env::var("REDIS_URL").expect("REDIS_URL must not be empty");

            let database_url = env::var("DATABASE_URL").expect("DATABASE_URL must not be empty");

            let runtime = tokio::runtime::Runtime::new().unwrap();

            let database = runtime
                .block_on(Database::connect(&database_url))
                .expect("connect with db fails");

            let redis_config = RedisConfig::from_url(redis_url);

            let redis_pool = redis_config
                .create_pool(Some(Runtime::Tokio1))
                .expect("failed creating the redis pool");

            app.manage(AppState {
                database,
                redis_pool,
            });

            Ok(())
        })
        .plugin(tauri_plugin_opener::init())
        .invoke_handler(tauri::generate_handler![
            register_user,
            login_user,
            get_user_profile,
            change_password,
            update_profile_picture,
            create_menu,
            get_menu_list,
            get_menu_by_id,
            update_menu,
            delete_menu,
            get_ingredient_list,
            add_item_to_cart,
            view_cart_items,
            remove_item_from_cart,
            get_active_vouchers,
            create_voucher,
            get_seller_ingredients,
            supply_ingredient_to_branch,
            get_notifications,
            send_notification,
            mark_notification_as_read,
            get_all_branches,
            create_branch,
            close_branch,
            create_job,
            get_all_jobs,
            apply_for_job,
            get_applications,
            update_application_status,
            approve_applicant,
            reject_applicant,
            delete_job,
            get_user_applications,
            process_transaction,
            get_transaction_by_id,
            update_transaction_item_status,
            get_user_transactions,
            cancel_transaction,
            update_branch_hours, 
            get_branch_with_hours,
            use_voucher,
            finalize_transaction,
            get_employee_list,
            reassign_employee,
        ])
        .run(tauri::generate_context!())
        .expect("there is an error while running the tauri app.");
}
