use crate::entity::{msmenu, msmenuingredient};
use crate::state::AppState;
use crate::ApiResponse;
use sea_orm::{ActiveModelTrait, ColumnTrait, EntityTrait, QueryFilter, Set, TransactionTrait};
use serde::{Deserialize, Serialize};
use tauri::State;

#[derive(Deserialize)]
pub struct CreateMenuIngredient {
    pub ingredient_id: i32,
    pub qty_needed: i32,
}

#[derive(Deserialize)]
pub struct CreateMenuRequest {
    pub name: String,
    pub description: Option<String>,
    pub price: i32,
    pub image: Option<Vec<u8>>,
    #[serde(rename = "type")]
    pub type_: Option<String>,
    pub ingredients: Vec<CreateMenuIngredient>,
}

#[derive(Serialize)]
pub struct MenuItemDto {
    pub menu_id: i32,
    pub name: String,
    pub description: Option<String>,
    pub price: i32,
    pub image_base64: Option<String>,
    pub r#type: Option<String>,
    pub is_available: bool,
}

#[tauri::command]
pub async fn create_menu(
    state: State<'_, AppState>,
    payload: CreateMenuRequest,
) -> Result<bool, String> {
    println!("create_menu invoked with payload:");
    println!("Name: {}", payload.name);
    println!("Price: {}", payload.price);

    let new_menu = msmenu::ActiveModel {
        name: Set(payload.name.clone()),
        description: Set(payload.description.clone()),
        price: Set(payload.price),
        image: Set(payload.image.clone()),
        r#type: Set(payload.type_.clone()),
        ..Default::default()
    };

    let inserted_menu = match new_menu.insert(&state.database).await {
        Ok(menu) => menu,
        Err(e) => {
            eprintln!("failed to insert into msmenu: {e}");
            return Err(format!("failed to insert menu: {e}"));
        }
    };

    for item in &payload.ingredients {
        println!(
            "inserting ingredient_id: {}, qty: {}",
            item.ingredient_id, item.qty_needed
        );

        let rel = msmenuingredient::ActiveModel {
            menu_id: Set(inserted_menu.menu_id),
            ingredient_id: Set(item.ingredient_id),
            qty_needed: Set(item.qty_needed),
            ..Default::default()
        };

        if let Err(e) = rel.insert(&state.database).await {
            eprintln!("failed to insert menu_ingredient: {e}");
            return Err(format!("failed to insert menu_ingredient: {e}"));
        }
    }

    println!("create_menu success");
    Ok(true)
}

#[tauri::command]
pub async fn get_menu_list(
    state: State<'_, AppState>,
) -> Result<ApiResponse<Vec<MenuItemDto>>, String> {
    use crate::entity::{msingredient, msmenuingredient};

    let menu_list = msmenu::Entity::find()
        .all(&state.database)
        .await
        .map_err(|e| format!("Database error: {}", e))?;

    let mut result = Vec::new();

    for menu in menu_list {
        let menu_id = menu.menu_id;

        let ingredients = msmenuingredient::Entity::find()
            .filter(msmenuingredient::Column::MenuId.eq(menu_id))
            .all(&state.database)
            .await
            .map_err(|e| format!("Error get ingredients: {e}"))?;

        let mut is_available = true;

        for ing in ingredients.iter() {
            let stock = msingredient::Entity::find()
                .filter(msingredient::Column::IngredientId.eq(ing.ingredient_id))
                .one(&state.database)
                .await
                .map_err(|e| format!("Error check stock: {e}"))?;

            if let Some(stock) = stock {
                if stock.stock < ing.qty_needed {
                    is_available = false;
                    break;
                }
            } else {
                is_available = false;
                break;
            }
        }

        result.push(MenuItemDto {
            menu_id: menu.menu_id,
            name: menu.name,
            description: menu.description,
            price: menu.price,
            image_base64: menu.image.map(|bytes| base64::encode(&bytes)),
            r#type: menu.r#type,
            is_available,
        });
    }

    Ok(ApiResponse::success(result))
}

#[tauri::command]
pub async fn update_menu(
    state: State<'_, AppState>,
    menu_id: i32,
    payload: CreateMenuRequest,
) -> Result<bool, String> {
    use crate::entity::msmenuingredient;

    let mut menu = msmenu::Entity::find_by_id(menu_id)
        .one(&state.database)
        .await
        .map_err(|e| format!("DB Error: {}", e))?
        .ok_or("Menu not found")?;

    let mut active = msmenu::ActiveModel::from(menu);
    active.name = Set(payload.name);
    active.description = Set(payload.description);
    active.price = Set(payload.price);
    active.image = Set(payload.image);
    active.r#type = Set(payload.type_);

    active
        .update(&state.database)
        .await
        .map_err(|e| e.to_string())?;

    msmenuingredient::Entity::delete_many()
        .filter(msmenuingredient::Column::MenuId.eq(menu_id))
        .exec(&state.database)
        .await
        .map_err(|e| e.to_string())?;

    for ing in &payload.ingredients {
        let new_rel = msmenuingredient::ActiveModel {
            menu_id: Set(menu_id),
            ingredient_id: Set(ing.ingredient_id),
            qty_needed: Set(ing.qty_needed),
            ..Default::default()
        };
        new_rel
            .insert(&state.database)
            .await
            .map_err(|e| e.to_string())?;
    }

    Ok(true)
}

#[tauri::command]
pub async fn delete_menu(state: State<'_, AppState>, menu_id: i32) -> Result<bool, String> {
    let result = msmenu::Entity::delete_by_id(menu_id)
        .exec(&state.database)
        .await
        .map_err(|e| format!("Failed to delete menu: {}", e))?;

    if result.rows_affected == 0 {
        return Err("Menu not found".to_string());
    }

    println!("delete_menu success, menu_id: {}", menu_id);
    Ok(true)
}

#[derive(Serialize)]
pub struct MenuDetailDto {
    pub menu_id: i32,
    pub name: String,
    pub description: Option<String>,
    pub price: i32,
    pub image: Option<String>,
    pub r#type: Option<String>,
}

#[tauri::command]
pub async fn get_menu_by_id(
    state: State<'_, AppState>,
    menu_id: i32,
) -> Result<ApiResponse<MenuDetailDto>, String> {
    let menu = msmenu::Entity::find_by_id(menu_id)
        .one(&state.database)
        .await
        .map_err(|e| format!("DB Error: {}", e))?
        .ok_or("Menu not found")?;

    let dto = MenuDetailDto {
        menu_id: menu.menu_id,
        name: menu.name,
        description: menu.description,
        price: menu.price,
        r#type: menu.r#type,
        image: menu.image.map(|img| base64::encode(&img)),
    };

    Ok(ApiResponse::success(dto))
}
