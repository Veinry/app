use serde::Serialize;

#[derive(Debug, thiserror::Error)]
pub enum LauncherError {
    #[error("database error: {0}")]
    Db(#[from] rusqlite::Error),

    #[error("i/o error: {0}")]
    Io(#[from] std::io::Error),

    #[error("network error: {0}")]
    Http(#[from] reqwest::Error),

    #[error("zip archive error: {0}")]
    Zip(#[from] zip::result::ZipError),

    #[error("json error: {0}")]
    Json(#[from] serde_json::Error),

    #[error("validation error: {0}")]
    Validation(String),

    #[error("not found: {0}")]
    NotFound(String),

    #[error("conflict: {0}")]
    Conflict(String),

    #[error("sha256 mismatch: expected {expected}, got {actual}")]
    ChecksumMismatch { expected: String, actual: String },

    #[error("microsoft/xbox auth error: {0}")]
    XboxAuth(String),

    #[error("bedrock runtime error: {0}")]
    Runtime(String),
}

#[derive(Serialize)]
struct ErrorPayload {
    code: &'static str,
    message: String,
}

impl LauncherError {
    pub fn code(&self) -> &'static str {
        match self {
            LauncherError::Db(_) => "db_error",
            LauncherError::Io(_) => "io_error",
            LauncherError::Http(_) => "http_error",
            LauncherError::Zip(_) => "zip_error",
            LauncherError::Json(_) => "json_error",
            LauncherError::Validation(_) => "validation_error",
            LauncherError::NotFound(_) => "not_found",
            LauncherError::Conflict(_) => "conflict",
            LauncherError::ChecksumMismatch { .. } => "checksum_mismatch",
            LauncherError::XboxAuth(_) => "xbox_auth_error",
            LauncherError::Runtime(_) => "runtime_error",
        }
    }
}

impl Serialize for LauncherError {
    fn serialize<S>(&self, serializer: S) -> Result<S::Ok, S::Error>
    where
        S: serde::Serializer,
    {
        ErrorPayload {
            code: self.code(),
            message: self.to_string(),
        }
        .serialize(serializer)
    }
}
