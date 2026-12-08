<?php
require 'config.php';
header('Content-Type: application/json');
function out($d, $c = 200) { http_response_code($c); echo json_encode($d); exit; }
try {
  $db = new PDO('mysql:host='.DB_HOST.';dbname='.DB_NAME.';charset=utf8mb4', DB_USER, DB_PASS,
    [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC]);
  $a = $_GET['a'] ?? '';
  $in = json_decode(file_get_contents('php://input'), true) ?? [];
  $q = fn($sql, $p = []) => ($s = $db->prepare($sql)) && $s->execute($p) ? $s : null;

  switch ($a) {
    case 'items':
      out($q("SELECT i.*, u.name AS borrower, l.due_at FROM items i
              LEFT JOIN loans l ON l.item_id = i.item_id AND l.returned_at IS NULL
              LEFT JOIN users u ON u.user_id = l.user_id ORDER BY i.name")->fetchAll());
    case 'users':
      out($q("SELECT * FROM users ORDER BY name")->fetchAll());
    case 'loans':
      $uid = $_GET['user_id'] ?? null;
      out($q("SELECT l.*, i.name AS item, i.category, u.name AS borrower,
                     (l.returned_at IS NULL AND l.due_at < NOW()) AS overdue
              FROM loans l JOIN items i USING(item_id) JOIN users u USING(user_id)
              ".($uid ? "WHERE l.user_id = ?" : "")." ORDER BY l.returned_at IS NOT NULL, l.due_at",
              $uid ? [$uid] : [])->fetchAll());
    case 'borrow':
      $days = max(1, min(14, (int)($in['days'] ?? 3)));
      $q("INSERT INTO loans (user_id,item_id,due_at) VALUES (?,?, NOW() + INTERVAL $days DAY)",
         [(int)$in['user_id'], (int)$in['item_id']]);
      out(['ok' => true]);
    case 'return':
      $s = $q("UPDATE loans SET returned_at = NOW() WHERE loan_id = ? AND returned_at IS NULL", [(int)$in['loan_id']]);
      out($s->rowCount() ? ['ok' => true] : ['error' => 'Loan not found or already returned.'], $s->rowCount() ? 200 : 400);
    case 'add_item':
      $q("INSERT INTO items (name,category) VALUES (?,?)", [trim($in['name']), $in['category']]);
      out(['ok' => true]);
    case 'set_status':
      $q("UPDATE items SET status = ? WHERE item_id = ? AND status <> 'borrowed'", [$in['status'], (int)$in['item_id']]);
      out(['ok' => true]);
    default: out(['error' => 'Unknown action'], 404);
  }
} catch (PDOException $e) {
  // Surface trigger / constraint messages (e.g. borrowing limit) to the UI
  $m = $e->errorInfo[2] ?? $e->getMessage();
  out(['error' => $e->getCode() === '45000' ? $m : 'Database error: '.$m], 400);
}
