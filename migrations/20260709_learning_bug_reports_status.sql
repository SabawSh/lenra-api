ALTER TABLE learning_bug_reports
  ADD COLUMN status ENUM('new', 'reviewing', 'fixed', 'closed')
    NOT NULL DEFAULT 'new'
    AFTER category;

