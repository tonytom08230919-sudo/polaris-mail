CREATE TABLE polaris_accounts (
    account_id char(32) NOT NULL PRIMARY KEY,
    user_id int(10) UNSIGNED NOT NULL,
    provider varchar(20) NOT NULL,
    subject_hash char(64) NOT NULL,
    revision integer NOT NULL DEFAULT 1,
    payload text NOT NULL,
    UNIQUE (user_id, provider, subject_hash),
    FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE INDEX polaris_accounts_subject ON polaris_accounts(subject_hash);

CREATE TABLE polaris_requests (
    request_hash char(64) NOT NULL PRIMARY KEY,
    user_id int(10) UNSIGNED NOT NULL,
    target_id char(32) NOT NULL,
    expires_at bigint NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE INDEX polaris_requests_expire ON polaris_requests(expires_at);
