CREATE DATABASE IF NOT EXISTS himaira_erp;
USE himaira_erp;

CREATE TABLE IF NOT EXISTS users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  username VARCHAR(100) NOT NULL UNIQUE,
  email VARCHAR(150) NOT NULL UNIQUE,
  role VARCHAR(50) DEFAULT 'user',
  status VARCHAR(30) DEFAULT 'Active',
  employeeCode VARCHAR(50) DEFAULT '',
  mobile VARCHAR(20) DEFAULT '',
  locationId VARCHAR(64) DEFAULT '',
  isDeleted TINYINT(1) DEFAULT 0,
  createdAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

INSERT IGNORE INTO users (username, email, role, status, isDeleted) VALUES
  ('root', 'root@himaira.com', 'superadmin', 'Active', 0),
  ('aman', 'aman@himaira.com', 'admin', 'Active', 0),
  ('farooq', 'farooq@himaira.com', 'tailor', 'Active', 0);
