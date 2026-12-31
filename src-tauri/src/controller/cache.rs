use deadpool_redis::redis::cmd;
use deadpool_redis::Pool as RedisPool;
use serde::{Deserialize, Serialize};

#[derive(Serialize, Deserialize)]
struct CachedData<T> {
    data: T,
}

pub async fn save_to_cache<T: Serialize>(
    pool: &RedisPool,
    key: &str,
    value: &T,
    expiration_seconds: usize,
) {
    let mut redis_conn = match pool.get().await {
        Ok(conn) => conn,
        Err(e) => {
            eprintln!("failed to connect to redis in save_to_cache: {}", e);
            return;
        }
    };

    let payload = match serde_json::to_string(&CachedData { data: value }) {
        Ok(data) => data,
        Err(e) => {
            eprintln!("failed to serialize data for redis cache: {}", e);
            return;
        }
    };

    if let Err(e) = cmd("SETEX")
        .arg(&[key, &expiration_seconds.to_string(), &payload])
        .query_async::<()>(&mut redis_conn)
        .await
    {
        eprintln!("failed to store data into redis (SETEX): {}", e);
    }
}

pub async fn remove_from_cache(pool: &RedisPool, key: &str) {
    let mut redis_conn = match pool.get().await {
        Ok(conn) => conn,
        Err(e) => {
            eprintln!("failed to connect to redis in remove_from_cache: {}", e);
            return;
        }
    };

    if let Err(e) = cmd("DEL")
        .arg(&[key])
        .query_async::<()>(&mut redis_conn)
        .await
    {
        eprintln!("failed to delete data from redis (DEL): {}", e);
    }
}

pub async fn fetch_from_cache<T: for<'de> Deserialize<'de>>(
    pool: &RedisPool,
    key: &str,
) -> Option<T> {
    let mut redis_conn = match pool.get().await {
        Ok(conn) => conn,
        Err(e) => {
            eprintln!("failed to connect to redis in fetch_from_cache: {}", e);
            return None;
        }
    };

    let cached_json: Option<String> =
        match cmd("GET").arg(&[key]).query_async(&mut redis_conn).await {
            Ok(value) => value,
            Err(e) => {
                eprintln!("failed to fetch data from redis (GET): {}", e);
                return None;
            }
        };

    if let Some(json) = cached_json {
        match serde_json::from_str::<CachedData<T>>(&json) {
            Ok(wrapper) => Some(wrapper.data),
            Err(e) => {
                eprintln!("failed to deserialize cached redis data: {}", e);
                None
            }
        }
    } else {
        None
    }
}
