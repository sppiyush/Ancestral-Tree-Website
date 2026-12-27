-- Files are kept outside the database, under storage_key.
CREATE TABLE photo (
    id              BIGINT       NOT NULL AUTO_INCREMENT PRIMARY KEY,
    tree_id         BIGINT       NOT NULL,
    person_id       BIGINT       NOT NULL,
    storage_key     VARCHAR(32)  NOT NULL,
    width           INT          NOT NULL,
    height          INT          NOT NULL,
    caption         VARCHAR(500) NULL,
    taken_year      INT          NULL,
    taken_month     INT          NULL,
    taken_day       INT          NULL,
    taken_precision VARCHAR(20)  NOT NULL,
    life_stage      VARCHAR(20)  NULL,
    is_profile      BOOLEAN      NOT NULL DEFAULT FALSE,
    version         INT          NOT NULL DEFAULT 0,
    created_at      DATETIME(6)  NOT NULL,
    -- Empty for ordinary photos, so the unique key allows only one profile photo each
    profile_of      BIGINT GENERATED ALWAYS AS (IF(is_profile, person_id, NULL)) VIRTUAL,
    CONSTRAINT uk_photo_storage_key UNIQUE (storage_key),
    CONSTRAINT uk_photo_profile UNIQUE (profile_of),
    CONSTRAINT fk_photo_person FOREIGN KEY (tree_id, person_id) REFERENCES person (tree_id, id),
    CONSTRAINT ck_photo_life_stage CHECK (life_stage IN ('INFANCY', 'CHILDHOOD', 'YOUTH', 'ADULTHOOD', 'LATER_LIFE'))
);

-- Files waiting to be deleted. A row outlives a crash, so no deleted photo is left on disk.
CREATE TABLE photo_file_cleanup (
    storage_key  VARCHAR(32) NOT NULL PRIMARY KEY,
    delete_after DATETIME(6) NOT NULL
);
