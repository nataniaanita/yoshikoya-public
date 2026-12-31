use crate::entity::msuser;
use sea_orm::{ColumnTrait, DatabaseConnection, EntityTrait, QueryFilter};

pub struct EmailUniqueSpec<'a> {
    pub db: &'a DatabaseConnection,
}

impl<'a> EmailUniqueSpec<'a> {
    pub async fn is_satisfied_by(&self, email: &str) -> bool {
        let result = msuser::Entity::find()
            .filter(msuser::Column::Credential.eq(email))
            .one(self.db)
            .await;

        match result {
            Ok(Some(_)) => false,
            Ok(None) => true,
            Err(_) => false,
        }
    }
}
