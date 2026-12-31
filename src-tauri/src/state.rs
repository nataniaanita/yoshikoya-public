use deadpool_redis::Pool as RedisPool;
use sea_orm::DatabaseConnection;

#[derive(Clone)]
pub struct AppState {
    pub database: DatabaseConnection,
    pub redis_pool: RedisPool,
}
