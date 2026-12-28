-- Finding shared trees by place
CREATE INDEX ix_family_tree_place ON family_tree (visibility, status, district_id, block, village);
