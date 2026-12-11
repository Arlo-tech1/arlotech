<?php
header('X-Robots-Tag: noindex, nofollow, nosnippet');
require_once __DIR__ . '/config.php';

function readReviews($strict = false) {
    $file = __DIR__ . '/reviews-store.php';
    if (!file_exists($file)) return [];
    $reviews = include $file;
    if ($strict && !is_array($reviews)) {
        throw new RuntimeException('Review data is invalid.');
    }
    return is_array($reviews) ? $reviews : [];
}

// Lock a persistent sidecar, not the data file that is replaced by rename().
// The OS releases flock if a PHP worker exits unexpectedly.
function withReviewsWriteLock($operation) {
    $lock = @fopen(__DIR__ . '/.reviews.lock', 'c');
    if ($lock === false) throw new RuntimeException('Could not open review lock.');
    $locked = false;
    $deadline = microtime(true) + 10;
    try {
        while (!$locked) {
            $wouldBlock = 0;
            $locked = flock($lock, LOCK_EX | LOCK_NB, $wouldBlock);
            if ($locked) break;
            if (!$wouldBlock) throw new RuntimeException('Could not lock review data.');
            if (microtime(true) >= $deadline) throw new RuntimeException('Review store is busy.', 503);
            usleep(25000);
        }
        return $operation();
    } finally {
        if ($locked) flock($lock, LOCK_UN);
        fclose($lock);
    }
}

function writeReviews($reviews) {
    $file = __DIR__ . '/reviews-store.php';
    $temporary = $file . '.' . bin2hex(random_bytes(8)) . '.tmp';
    $contents = "<?php\nreturn " . var_export(array_values($reviews), true) . ";\n";
    $handle = @fopen($temporary, 'x');
    if ($handle === false) throw new RuntimeException('Could not open temporary review file.');
    try {
        $length = strlen($contents);
        $written = 0;
        while ($written < $length) {
            $count = fwrite($handle, substr($contents, $written));
            if ($count === false || $count === 0) throw new RuntimeException('Could not write review data.');
            $written += $count;
        }
        if (!fflush($handle)) throw new RuntimeException('Could not flush review data.');
        if (function_exists('fsync') && !fsync($handle)) throw new RuntimeException('Could not sync review data.');
        fclose($handle);
        $handle = false;
        $permissions = @fileperms($file);
        if ($permissions !== false) @chmod($temporary, $permissions & 0777);
        if (!@rename($temporary, $file)) throw new RuntimeException('Could not replace review data.');
        if (function_exists('opcache_invalidate')) @opcache_invalidate($file, true);
    } finally {
        if ($handle !== false) fclose($handle);
        if (file_exists($temporary)) @unlink($temporary);
    }
    return true;
}

function runReviewsWrite($operation, $message) {
    try {
        return withReviewsWriteLock($operation);
    } catch (Throwable $error) {
        error_log('Review write failed: ' . $error->getMessage());
        $busy = $error->getCode() === 503;
        http_response_code($busy ? 503 : 500);
        echo json_encode(['error' => $busy ? 'Review store is busy. Please try again.' : $message]);
        exit();
    }
}

function requestHasAuthorization() {
    $authorization = '';
    foreach (['HTTP_AUTHORIZATION', 'REDIRECT_HTTP_AUTHORIZATION', 'REDIRECT_HTTP_HTTP_AUTHORIZATION'] as $key) {
        if (!empty($_SERVER[$key])) {
            $authorization = $_SERVER[$key];
            break;
        }
    }
    if (!$authorization && function_exists('getallheaders')) {
        foreach (getallheaders() as $key => $value) {
            if (strtolower($key) === 'authorization') {
                $authorization = $value;
                break;
            }
        }
    }
    return $authorization !== '';
}

$method = $_SERVER['REQUEST_METHOD'];

if ($method === 'GET') {
    header('Cache-Control: no-store');
    header('Vary: Authorization');
    $admin = requestHasAuthorization();
    if ($admin) {
        checkAuth();
    }
    $reviews = readReviews();
    if (!$admin) {
        $reviews = array_values(array_filter($reviews, function ($review) {
            return ($review['status'] ?? '') === 'approved';
        }));
    }
    echo json_encode($reviews, JSON_UNESCAPED_UNICODE);
    exit();
}

if ($method === 'POST') {
    $input = json_decode(file_get_contents('php://input'), true);
    if (!is_array($input)) {
        http_response_code(400);
        echo json_encode(['error' => 'Invalid review data']);
        exit();
    }

    // Silently accept honeypot submissions without adding them to the queue.
    if (!empty($input['website'])) {
        http_response_code(201);
        echo json_encode(['success' => true]);
        exit();
    }

    $ip = $_SERVER['REMOTE_ADDR'] ?? 'unknown';
    $lockFile = sys_get_temp_dir() . '/arlo_reviews_' . md5($ip) . '.json';
    $window = 15 * 60;
    $limit = 5;
    $attempts = ['count' => 0, 'first' => time()];
    if (file_exists($lockFile)) {
        $stored = json_decode(file_get_contents($lockFile), true);
        if ($stored && (time() - $stored['first']) < $window) {
            $attempts = $stored;
        }
    }
    if ($attempts['count'] >= $limit) {
        http_response_code(429);
        echo json_encode(['error' => 'Too many submissions. Please try again later.']);
        exit();
    }

    $name = trim($input['name'] ?? '');
    $business = trim($input['business'] ?? '');
    $quote = trim($input['quote'] ?? '');
    $rating = filter_var($input['rating'] ?? null, FILTER_VALIDATE_INT);
    $quoteLength = function_exists('mb_strlen') ? mb_strlen($quote) : strlen($quote);

    if ($name === '' || strlen($name) > 100 || strlen($business) > 120 ||
        $rating === false || $rating < 1 || $rating > 5 || $quoteLength < 10 || $quoteLength > 1200) {
        http_response_code(400);
        echo json_encode(['error' => 'Enter your name, a rating from 1 to 5, and a review between 10 and 1,200 characters.']);
        exit();
    }

    $attempts['count']++;
    file_put_contents($lockFile, json_encode($attempts), LOCK_EX);

    $review = [
        'id' => bin2hex(random_bytes(12)),
        'name' => $name,
        'business' => $business,
        'rating' => $rating,
        'quote' => $quote,
        'image' => '',
        'status' => 'pending',
        'createdAt' => gmdate(DATE_ATOM),
    ];
    runReviewsWrite(function() use ($review) {
        $reviews = readReviews(true);
        $reviews[] = $review;
        writeReviews($reviews);
    }, 'Could not save your review. Please try again later.');

    http_response_code(201);
    echo json_encode(['success' => true]);
    exit();
}

if ($method === 'PUT') {
    checkAuth();
    $input = json_decode(file_get_contents('php://input'), true);
    $id = is_array($input) ? ($input['id'] ?? '') : '';
    $status = is_array($input) ? ($input['status'] ?? '') : '';
    if ($id === '' || !in_array($status, ['approved', 'rejected'], true)) {
        http_response_code(400);
        echo json_encode(['error' => 'A review ID and valid moderation status are required']);
        exit();
    }

    $found = runReviewsWrite(function() use ($id, $status) {
        $reviews = readReviews(true);
        $found = false;
        foreach ($reviews as &$review) {
            if ($review['id'] === $id) {
                $review['status'] = $status;
                $found = true;
                break;
            }
        }
        unset($review);
        if ($found) writeReviews($reviews);
        return $found;
    }, 'Could not update review');

    if (!$found) {
        http_response_code(404);
        echo json_encode(['error' => 'Review not found']);
        exit();
    }
    echo json_encode(['success' => true]);
    exit();
}

http_response_code(405);
echo json_encode(['error' => 'Method not allowed']);
