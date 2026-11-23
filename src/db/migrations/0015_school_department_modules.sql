CREATE TABLE erp_school.department (
  campus_id uuid NOT NULL REFERENCES erp_school.workspace,
  id text NOT NULL, role text NOT NULL CHECK(role IN ('registrar','faculty','accounts','parent')),
  name text NOT NULL,
  PRIMARY KEY(campus_id,id), UNIQUE(campus_id,id,role)
);
CREATE UNIQUE INDEX school_department_unique_name ON erp_school.department(campus_id,lower(name));
CREATE TABLE erp_school.department_member (
  campus_id uuid NOT NULL, account_id uuid NOT NULL REFERENCES erp_identity.account,
  role text NOT NULL, department_id text NOT NULL,
  PRIMARY KEY(campus_id,account_id,role),
  FOREIGN KEY(campus_id,department_id,role) REFERENCES erp_school.department(campus_id,id,role)
);
CREATE TABLE erp_school.department_module (
  campus_id uuid NOT NULL, department_id text NOT NULL,
  module text NOT NULL CHECK(module IN ('classes','attendance','assessments','admissions','student-records','fees','access-links')),
  enabled boolean NOT NULL,
  PRIMARY KEY(campus_id,department_id,module),
  FOREIGN KEY(campus_id,department_id) REFERENCES erp_school.department(campus_id,id)
);
INSERT INTO erp_school.department
SELECT w.campus_id,d.role,d.role,d.name FROM erp_school.workspace w
CROSS JOIN (VALUES ('registrar','School Administration'),('faculty','Teaching'),('accounts','Accounts'),('parent','Parent Services')) d(role,name);

CREATE FUNCTION erp_school.create_default_departments() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO erp_school.department(campus_id,id,role,name) VALUES
    (NEW.campus_id,'registrar','registrar','School Administration'),
    (NEW.campus_id,'faculty','faculty','Teaching'),
    (NEW.campus_id,'accounts','accounts','Accounts'),
    (NEW.campus_id,'parent','parent','Parent Services');
  RETURN NEW;
END;
$$;
CREATE TRIGGER school_workspace_default_departments AFTER INSERT ON erp_school.workspace
FOR EACH ROW EXECUTE FUNCTION erp_school.create_default_departments();
