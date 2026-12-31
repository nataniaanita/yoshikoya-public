use crate::spec::Specification;

pub struct PasswordMinLengthSpec {
    pub min_length: usize,
}

impl Specification<String> for PasswordMinLengthSpec {
    fn is_satisfied_by(&self, password: &String) -> bool {
        password.len() >= self.min_length
    }
}
