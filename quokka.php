<?php
error_reporting(E_ALL);
ini_set('display_errors', '0');
ini_set('log_errors', '1');

ob_start();

set_error_handler(function ($severity, $message, $file, $line) {
    error_log('[interest] ' . $message);
    return true;
});

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store, no-cache, must-revalidate');
header('X-Content-Type-Options: nosniff');

$to = 'contact@surelm.com';
$from = 'no-reply@surelm.com';

define('MAX_TEXT_LENGTH', 5000);
define('MAX_SHORT_LENGTH', 120);
define('THROTTLE_WINDOW', 60);
define('THROTTLE_MAX', 5);
define('HONEYPOT_FIELD', 'website_url');
define('IDEM_DIR', sys_get_temp_dir() . '/surelm_interest_idem');
define('IDEM_TOKEN_MAX', 64);

$INTEREST_TYPES = array(
    'Financial institution / partner',
    'Local facilitator / field team',
    'Community organization',
    'Investor / ecosystem partner',
    'General enquiry'
);

function respond($success, $payload = array())
{
    $body = array_merge(array('success' => (bool) $success), $payload);
    while (ob_get_level() > 0) {
        ob_end_clean();
    }
    if (!headers_sent()) {
        http_response_code(200);
        header('Content-Type: application/json; charset=utf-8');
        header('Cache-Control: no-store, no-cache, must-revalidate');
    }
    echo json_encode($body);
    exit;
}

function fail($message, $fields = array())
{
    respond(false, array_merge(array('error' => $message), array('fields' => (object) $fields)));
}

function post_string($key, $max_length = 0)
{
    if (!array_key_exists($key, $_POST)) return '';
    $value = $_POST[$key];
    if (is_array($value)) fail('Malformed submission. Please reload the page and try again.');
    if (!is_string($value)) $value = '';
    $stripped = preg_replace('/[\x00-\x1F\x7F]/', '', $value);
    $value = trim($stripped === null ? $value : $stripped);
    if ($max_length > 0) {
        $value = function_exists('mb_substr')
            ? mb_substr($value, 0, $max_length, 'UTF-8')
            : substr($value, 0, $max_length);
    }
    return $value;
}

function idem_path($token)
{
    if ($token === '') return null;
    if (!is_dir(IDEM_DIR)) @mkdir(IDEM_DIR, 0700, true);
    if (is_dir(IDEM_DIR)) @chmod(IDEM_DIR, 0700);
    if (!is_dir(IDEM_DIR) || !is_writable(IDEM_DIR)) return null;
    return IDEM_DIR . '/' . hash('sha256', $token) . '.dat';
}

function idem_read($path)
{
    if ($path === null || !is_readable($path)) return null;
    $raw = @file_get_contents($path);
    if ($raw === false || $raw === '') return null;
    $decoded = json_decode($raw, true);
    return is_array($decoded) ? $decoded : null;
}

function idem_write($path, $payload)
{
    if ($path === null) return;
    @file_put_contents($path, json_encode($payload), LOCK_EX);
    @chmod($path, 0600);
}

function idem_clear($path)
{
    if ($path !== null) @unlink($path);
}

function client_ip()
{
    return isset($_SERVER['REMOTE_ADDR']) ? (string) $_SERVER['REMOTE_ADDR'] : 'unknown';
}

function throttle_record($file)
{
    @file_put_contents($file, time() . "\n", FILE_APPEND | LOCK_EX);
    @chmod($file, 0600);
}

if (!isset($_SERVER['REQUEST_METHOD']) || $_SERVER['REQUEST_METHOD'] !== 'POST') {
    respond(false, array('error' => 'Invalid request method.'));
}

if (post_string(HONEYPOT_FIELD) !== '') {
    respond(false, array('error' => 'Your submission could not be processed.'));
}

$token = post_string('submit_token', IDEM_TOKEN_MAX);
$idem_file = idem_path($token);
if ($idem_file !== null) {
    $seen = idem_read($idem_file);
    if ($seen !== null) respond(true);
}

$throttle_file = sys_get_temp_dir() . '/surelm_interest_rate_' . substr(sha1(client_ip()), 0, 24) . '.dat';
if (is_readable($throttle_file)) {
    $stamps = array_filter(array_map('floatval', @file($throttle_file) ?: array()));
    $cutoff = time() - THROTTLE_WINDOW;
    $recent = array_filter($stamps, function ($stamp) use ($cutoff) {
        return $stamp >= $cutoff;
    });
    if (count($recent) >= THROTTLE_MAX) {
        respond(false, array('error' => 'Too many submissions. Please wait a minute and try again.'));
    }
}

if (empty($_POST) && isset($_SERVER['CONTENT_LENGTH']) && (int) $_SERVER['CONTENT_LENGTH'] > 0) {
    respond(false, array('error' => 'The submission was too large for the server. Please try again.'));
}

$fields = array(
    'fullname' => post_string('fullname', MAX_SHORT_LENGTH),
    'email' => post_string('email', 254),
    'phone' => post_string('phone', 40),
    'organization' => post_string('organization', MAX_SHORT_LENGTH),
    'interest_type' => post_string('interest_type', MAX_SHORT_LENGTH),
    'linkedin' => post_string('linkedin', 500),
    'message' => post_string('message', MAX_TEXT_LENGTH)
);

$errors = array();
foreach (array('fullname', 'email', 'interest_type', 'message') as $key) {
    if ($fields[$key] === '') $errors[$key] = 'This field is required.';
}
if ($fields['email'] !== '' && !filter_var($fields['email'], FILTER_VALIDATE_EMAIL)) {
    $errors['email'] = 'Please enter a valid email address.';
}
if ($fields['linkedin'] !== '' && !filter_var($fields['linkedin'], FILTER_VALIDATE_URL)) {
    $errors['linkedin'] = 'Please enter a valid URL.';
}
if ($fields['phone'] !== '' && !preg_match('/^[+]?[\d\s\-()]{7,20}$/', $fields['phone'])) {
    $errors['phone'] = 'Please enter a valid phone number.';
}
if ($fields['interest_type'] !== '' && !in_array($fields['interest_type'], $INTEREST_TYPES, true)) {
    $errors['interest_type'] = 'Please choose a valid interest type.';
}
if (!empty($errors)) {
    fail('Please fix the highlighted fields and try again.', $errors);
}

$subject = 'New SureLM Interest from ' . $fields['fullname'];
$email_body = "New SureLM Interest Submission\n\n";
$email_body .= "Name: {$fields['fullname']}\n";
$email_body .= "Email: {$fields['email']}\n";
$email_body .= "Phone: {$fields['phone']}\n";
$email_body .= "Organization: {$fields['organization']}\n";
$email_body .= "Interest Type: {$fields['interest_type']}\n";
$email_body .= "LinkedIn/Website: {$fields['linkedin']}\n\n";
$email_body .= "--- Message ---\n{$fields['message']}\n";

$headers = "From: {$from}\r\n";
$headers .= "Reply-To: {$fields['email']}\r\n";
$headers .= "MIME-Version: 1.0\r\n";
$headers .= "Content-Type: text/plain; charset=UTF-8\r\n";
$headers .= "Content-Transfer-Encoding: 8bit\r\n";

idem_write($idem_file, array('success' => true));

if (@mail($to, $subject, $email_body, $headers)) {
    throttle_record($throttle_file);
    respond(true);
}

idem_clear($idem_file);
respond(false, array('error' => 'We could not send your note right now. Your details are still here — please try again.'));
