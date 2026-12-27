-- Emails use a binary collation: the default one treats "jose" and "josé" as
-- equal, which would let one person's address match another's.
CREATE TABLE app_user (
    id                  BIGINT       NOT NULL AUTO_INCREMENT PRIMARY KEY,
    name                VARCHAR(120) NOT NULL,
    email               VARCHAR(254) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
    password_hash       VARCHAR(255) NOT NULL,
    role                VARCHAR(20)  NOT NULL DEFAULT 'USER',
    email_verified_at   DATETIME(6)  NULL,
    family_relationship VARCHAR(120) NULL,
    created_at          DATETIME(6)  NOT NULL,
    CONSTRAINT uk_app_user_email UNIQUE (email),
    CONSTRAINT ck_app_user_role CHECK (role IN ('USER', 'MODERATOR', 'ADMIN'))
);

CREATE TABLE verification_code (
    id          BIGINT      NOT NULL AUTO_INCREMENT PRIMARY KEY,
    user_id     BIGINT      NOT NULL,
    purpose     VARCHAR(20) NOT NULL,
    code_hash   VARCHAR(64) NOT NULL,
    expires_at  DATETIME(6) NOT NULL,
    attempts    INT         NOT NULL DEFAULT 0,
    CONSTRAINT uk_verification_code UNIQUE (user_id, purpose),
    CONSTRAINT fk_verification_code_user FOREIGN KEY (user_id) REFERENCES app_user (id) ON DELETE CASCADE,
    CONSTRAINT ck_verification_code_purpose CHECK (purpose IN ('VERIFY_EMAIL', 'RESET_PASSWORD'))
);
