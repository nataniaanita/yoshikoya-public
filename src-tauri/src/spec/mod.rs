pub mod email_unique_spec;
pub mod password_spec;

pub trait Specification<T> {
    fn is_satisfied_by(&self, item: &T) -> bool;
}
