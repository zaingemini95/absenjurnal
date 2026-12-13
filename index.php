<?php
declare(strict_types=1);
require_once __DIR__ . '/config/koneksi.php';

if (is_logged_in()) {
    header('Location: mobile/index.php');
} else {
    header('Location: login.php');
}
exit;
