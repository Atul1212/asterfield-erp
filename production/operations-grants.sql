-- Run with psql as schema owner: psql -v runtime_role=erp_runtime -f production/operations-grants.sql
GRANT USAGE ON SCHEMA erp_operations TO :"runtime_role";
GRANT SELECT ON erp_operations.workspace, erp_operations.operator TO :"runtime_role";
-- PostgreSQL row locking needs UPDATE privilege on at least one column.
GRANT UPDATE(campus) ON erp_operations.workspace TO :"runtime_role";
GRANT SELECT,INSERT ON erp_operations.entry,erp_operations.command,erp_operations.history TO :"runtime_role";
GRANT UPDATE(payload) ON erp_operations.entry TO :"runtime_role";
GRANT USAGE ON ALL SEQUENCES IN SCHEMA erp_operations TO :"runtime_role";
