CREATE TABLE moderator_district (
    user_id     BIGINT NOT NULL,
    district_id INT    NOT NULL,
    PRIMARY KEY (user_id, district_id),
    CONSTRAINT fk_moderator_district_user FOREIGN KEY (user_id) REFERENCES app_user (id) ON DELETE CASCADE,
    CONSTRAINT fk_moderator_district_district FOREIGN KEY (district_id) REFERENCES district (id)
);

-- revision goes up with every change to the family, so a moderator approves exactly what they read.
ALTER TABLE family_tree
    ADD COLUMN revision     INT         NOT NULL DEFAULT 0,
    ADD COLUMN declared_at  DATETIME(6) NULL,
    ADD COLUMN submitted_at DATETIME(6) NULL,
    ADD COLUMN verified_at  DATETIME(6) NULL;

-- verified_facts holds the name, dates and parents as last reviewed, to compare with later edits.
ALTER TABLE person
    ADD COLUMN review_state   VARCHAR(20)   NOT NULL DEFAULT 'NOT_REVIEWED',
    ADD COLUMN verified_facts VARCHAR(4000) NULL,
    ADD CONSTRAINT ck_person_review_state CHECK (review_state IN ('NOT_REVIEWED', 'VERIFIED', 'NEEDS_REVIEW'));

CREATE TABLE review_event (
    id          BIGINT        NOT NULL AUTO_INCREMENT PRIMARY KEY,
    tree_id     BIGINT        NOT NULL,
    person_id   BIGINT        NULL,
    actor_id    BIGINT        NULL,
    from_status VARCHAR(20)   NOT NULL,
    to_status   VARCHAR(20)   NOT NULL,
    reason      VARCHAR(1000) NULL,
    created_at  DATETIME(6)   NOT NULL,
    CONSTRAINT fk_review_event_tree FOREIGN KEY (tree_id) REFERENCES family_tree (id) ON DELETE CASCADE,
    CONSTRAINT fk_review_event_person FOREIGN KEY (person_id) REFERENCES person (id) ON DELETE SET NULL,
    CONSTRAINT fk_review_event_actor FOREIGN KEY (actor_id) REFERENCES app_user (id) ON DELETE SET NULL
);

-- Changes to accounts, such as a new moderator, belong to no tree.
ALTER TABLE audit_log MODIFY COLUMN tree_id BIGINT NULL;

-- The email and message are erased when a request is closed.
CREATE TABLE removal_request (
    id            BIGINT        NOT NULL AUTO_INCREMENT PRIMARY KEY,
    tree_id       BIGINT        NULL,
    contact_email VARCHAR(254)  NULL,
    details       VARCHAR(2000) NULL,
    status        VARCHAR(20)   NOT NULL DEFAULT 'OPEN',
    handled_by    BIGINT        NULL,
    created_at    DATETIME(6)   NOT NULL,
    handled_at    DATETIME(6)   NULL,
    CONSTRAINT fk_removal_request_tree FOREIGN KEY (tree_id) REFERENCES family_tree (id) ON DELETE SET NULL,
    CONSTRAINT fk_removal_request_handler FOREIGN KEY (handled_by) REFERENCES app_user (id) ON DELETE SET NULL,
    CONSTRAINT ck_removal_request_status CHECK (status IN ('OPEN', 'DONE', 'DECLINED'))
);
