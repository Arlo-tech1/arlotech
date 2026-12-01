# Arlotech website

This repository contains the website and PHP API exported from the cPanel document root.

## Server-only configuration

`api/config.php` contains the live admin password and stays on the server. It is intentionally excluded from Git. Use `api/config.example.php` as a template when preparing another server, and set a strong private password there.

`api/posts.json` holds the current site content. The cPanel copy is live data. Automated deployment must preserve it when syncing site files.
