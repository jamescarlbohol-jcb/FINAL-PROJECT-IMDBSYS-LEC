CREATE DATABASE IF NOT EXISTS campus_borrowing CHARACTER SET utf8mb4;
USE campus_borrowing;
DROP TABLE IF EXISTS loans; DROP TABLE IF EXISTS items; DROP TABLE IF EXISTS users;

CREATE TABLE users (
  user_id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  email VARCHAR(120) NOT NULL UNIQUE,
  role ENUM('student','faculty','staff') NOT NULL DEFAULT 'student'
);
CREATE TABLE items (
  item_id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  category ENUM('Laptop','Camera','Projector','Book','Lab Equipment','Other') NOT NULL,
  status ENUM('available','borrowed','maintenance') NOT NULL DEFAULT 'available'
);
CREATE TABLE loans (
  loan_id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  item_id INT NOT NULL,
  borrowed_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  due_at DATETIME NOT NULL,
  returned_at DATETIME NULL,
  -- Rule: an item can have only ONE open loan (NULL values are ignored by UNIQUE)
  open_item INT GENERATED ALWAYS AS (IF(returned_at IS NULL, item_id, NULL)) STORED,
  UNIQUE KEY uq_one_open_loan (open_item),
  CONSTRAINT chk_due CHECK (due_at > borrowed_at),
  FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE RESTRICT,
  FOREIGN KEY (item_id) REFERENCES items(item_id) ON DELETE RESTRICT
);

DELIMITER //
CREATE TRIGGER trg_loan_before BEFORE INSERT ON loans FOR EACH ROW
BEGIN
  IF (SELECT status FROM items WHERE item_id = NEW.item_id) <> 'available' THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'This item is not available for borrowing.';
  END IF;
  IF (SELECT COUNT(*) FROM loans WHERE user_id = NEW.user_id AND returned_at IS NULL) >= 3 THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Borrowing limit reached: max 3 active loans per user.';
  END IF;
  IF (SELECT COUNT(*) FROM loans WHERE user_id = NEW.user_id AND returned_at IS NULL AND due_at < NOW()) > 0 THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Return your overdue items before borrowing again.';
  END IF;
END//
CREATE TRIGGER trg_loan_after_ins AFTER INSERT ON loans FOR EACH ROW
  UPDATE items SET status = 'borrowed' WHERE item_id = NEW.item_id//
CREATE TRIGGER trg_loan_after_upd AFTER UPDATE ON loans FOR EACH ROW
BEGIN
  IF OLD.returned_at IS NULL AND NEW.returned_at IS NOT NULL THEN
    UPDATE items SET status = 'available' WHERE item_id = NEW.item_id AND status = 'borrowed';
  END IF;
END//
DELIMITER ;

INSERT INTO users (name,email,role) VALUES
 ('Ana Reyes','ana@campus.edu','student'),('Ben Cruz','ben@campus.edu','student'),
 ('Dr. Lim','lim@campus.edu','faculty'),('Carla Diaz','carla@campus.edu','staff');
INSERT INTO items (name,category,status) VALUES
 ('Dell Latitude 5420','Laptop','available'),('Lenovo ThinkPad T14','Laptop','available'),
 ('Canon EOS 200D','Camera','available'),('Epson EB-X06 Projector','Projector','available'),
 ('Database Systems (Elmasri)','Book','available'),('Digital Multimeter','Lab Equipment','available'),
 ('Arduino Starter Kit','Lab Equipment','maintenance'),('GoPro Hero 9','Camera','available');
INSERT INTO loans (user_id,item_id,borrowed_at,due_at) VALUES
 (2,2,NOW() - INTERVAL 6 DAY, NOW() - INTERVAL 1 DAY),
 (1,3,NOW() - INTERVAL 1 DAY, NOW() + INTERVAL 3 DAY);
