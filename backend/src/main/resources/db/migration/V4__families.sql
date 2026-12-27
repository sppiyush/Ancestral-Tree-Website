-- One user can own several trees, so the relationship to the family belongs to the tree.
ALTER TABLE app_user DROP COLUMN family_relationship;

CREATE TABLE family_tree (
    id                 BIGINT       NOT NULL AUTO_INCREMENT PRIMARY KEY,
    owner_id           BIGINT       NOT NULL,
    district_id        INT          NOT NULL,
    block              VARCHAR(120) NULL,
    village            VARCHAR(120) NULL,
    family_name        VARCHAR(120) NOT NULL,
    owner_relationship VARCHAR(120) NULL,
    visibility         VARCHAR(20)  NOT NULL DEFAULT 'PRIVATE',
    status             VARCHAR(20)  NOT NULL DEFAULT 'DRAFT',
    version            INT          NOT NULL DEFAULT 0,
    created_at         DATETIME(6)  NOT NULL,
    CONSTRAINT fk_family_tree_owner FOREIGN KEY (owner_id) REFERENCES app_user (id),
    CONSTRAINT fk_family_tree_district FOREIGN KEY (district_id) REFERENCES district (id),
    CONSTRAINT ck_family_tree_visibility CHECK (visibility IN ('PRIVATE', 'MEMBERS', 'PUBLIC')),
    CONSTRAINT ck_family_tree_status CHECK (status IN ('DRAFT', 'SUBMITTED', 'VERIFIED', 'CHANGES_REQUESTED'))
);

-- Dates keep only the parts that are known. A missing month or day stays empty.
CREATE TABLE person (
    id              BIGINT        NOT NULL AUTO_INCREMENT PRIMARY KEY,
    tree_id         BIGINT        NOT NULL,
    name_en         VARCHAR(120)  NULL,
    name_hi         VARCHAR(120)  NULL,
    gender          VARCHAR(20)   NOT NULL,
    birth_year      INT           NULL,
    birth_month     INT           NULL,
    birth_day       INT           NULL,
    birth_precision VARCHAR(20)   NOT NULL,
    birth_place     VARCHAR(160)  NULL,
    death_year      INT           NULL,
    death_month     INT           NULL,
    death_day       INT           NULL,
    death_precision VARCHAR(20)   NOT NULL,
    death_place     VARCHAR(160)  NULL,
    life_status     VARCHAR(20)   NOT NULL,
    occupation      VARCHAR(160)  NULL,
    biography       VARCHAR(4000) NULL,
    gotra           VARCHAR(80)   NULL,
    version         INT           NOT NULL DEFAULT 0,
    CONSTRAINT uk_person_tree UNIQUE (tree_id, id),
    CONSTRAINT fk_person_tree FOREIGN KEY (tree_id) REFERENCES family_tree (id),
    CONSTRAINT ck_person_gender CHECK (gender IN ('MALE', 'FEMALE', 'OTHER', 'UNKNOWN')),
    CONSTRAINT ck_person_life_status CHECK (life_status IN ('LIVING', 'DECEASED', 'UNKNOWN'))
);

-- Keys on (tree_id, id) make it impossible to link people from different trees.
CREATE TABLE partnership (
    id              BIGINT      NOT NULL AUTO_INCREMENT PRIMARY KEY,
    tree_id         BIGINT      NOT NULL,
    partner1_id     BIGINT      NOT NULL,
    partner2_id     BIGINT      NULL,
    start_year      INT         NULL,
    start_month     INT         NULL,
    start_day       INT         NULL,
    start_precision VARCHAR(20) NOT NULL,
    end_year        INT         NULL,
    end_month       INT         NULL,
    end_day         INT         NULL,
    end_precision   VARCHAR(20) NOT NULL,
    end_reason      VARCHAR(20) NULL,
    version         INT         NOT NULL DEFAULT 0,
    CONSTRAINT uk_partnership_tree UNIQUE (tree_id, id),
    CONSTRAINT fk_partnership_partner1 FOREIGN KEY (tree_id, partner1_id) REFERENCES person (tree_id, id),
    CONSTRAINT fk_partnership_partner2 FOREIGN KEY (tree_id, partner2_id) REFERENCES person (tree_id, id),
    CONSTRAINT ck_partnership_people CHECK (partner1_id <> partner2_id),
    CONSTRAINT ck_partnership_end_reason CHECK (end_reason IN ('DEATH', 'DIVORCE', 'SEPARATION', 'UNKNOWN'))
);

CREATE TABLE parent_child (
    id             BIGINT      NOT NULL AUTO_INCREMENT PRIMARY KEY,
    tree_id        BIGINT      NOT NULL,
    parent_id      BIGINT      NOT NULL,
    child_id       BIGINT      NOT NULL,
    type           VARCHAR(20) NOT NULL,
    partnership_id BIGINT      NULL,
    CONSTRAINT uk_parent_child UNIQUE (parent_id, child_id),
    CONSTRAINT fk_parent_child_parent FOREIGN KEY (tree_id, parent_id) REFERENCES person (tree_id, id),
    CONSTRAINT fk_parent_child_child FOREIGN KEY (tree_id, child_id) REFERENCES person (tree_id, id),
    CONSTRAINT fk_parent_child_partnership FOREIGN KEY (tree_id, partnership_id) REFERENCES partnership (tree_id, id),
    CONSTRAINT ck_parent_child_people CHECK (parent_id <> child_id),
    CONSTRAINT ck_parent_child_type CHECK (type IN ('BIOLOGICAL', 'ADOPTED', 'STEP'))
);

-- Field names only, never values, so deleted personal details do not survive here.
CREATE TABLE audit_log (
    id             BIGINT       NOT NULL AUTO_INCREMENT PRIMARY KEY,
    actor_id       BIGINT       NULL,
    tree_id        BIGINT       NOT NULL,
    entity_type    VARCHAR(20)  NOT NULL,
    entity_id      BIGINT       NOT NULL,
    action         VARCHAR(20)  NOT NULL,
    changed_fields VARCHAR(500) NULL,
    created_at     DATETIME(6)  NOT NULL,
    CONSTRAINT fk_audit_log_actor FOREIGN KEY (actor_id) REFERENCES app_user (id) ON DELETE SET NULL,
    CONSTRAINT fk_audit_log_tree FOREIGN KEY (tree_id) REFERENCES family_tree (id) ON DELETE CASCADE
);
