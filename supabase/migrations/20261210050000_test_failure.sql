-- Temporary migration to prove CI catches failures
-- This will be reverted immediately

CREATE TABLE this_will_fail_because_of_bad_syntax (
  id uuid PRIMARY KEY,
  -- Missing closing paren to cause syntax error
  name text
;
