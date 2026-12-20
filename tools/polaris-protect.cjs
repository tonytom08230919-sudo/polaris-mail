// Repository administration only. Never changes visibility or replaces existing protections.
'use strict';
const {spawnSync} = require('node:child_process');
const {existsSync} = require('node:fs');
const {join} = require('node:path');

const repo = 'tonytom08230919-sudo/roundcubemail-polaris';
const branch = '/branches/polaris';
const winGh = join(process.env.ProgramFiles || 'C:\\Program Files', 'GitHub CLI', 'gh.exe');
const gh = process.platform === 'win32' && existsSync(winGh) ? winGh : 'gh';
const [mode = '--check'] = process.argv.slice(2);
const apply = mode === '--apply';

function api(path, method = 'GET', body) {
    if (method !== 'GET' && !apply) throw Error('只读模式禁止写入');
    const args = ['api', '--hostname', 'github.com', '--include', '--method', method,
        '-H', 'X-GitHub-Api-Version: 2026-03-10', '/repos/' + repo + path];
    if (body) args.push('--input', '-');
    const result = spawnSync(gh, args, {
        encoding: 'utf8', windowsHide: true, timeout: 30000, input: JSON.stringify(body),
        env: {...process.env, GH_PROMPT_DISABLED: '1', NO_COLOR: '1'}
    });
    if (result.error) throw Error('无法运行 gh，请检查 GitHub CLI 安装和网络连接');
    const status = Number(/^HTTP\/\S+ (\d{3})/.exec(result.stdout)?.[1]);
    const where = method + ' ' + (path || repo);
    if (!status) throw Error(where + ' 请求失败，请检查网络和 gh auth status');
    if (method === 'GET' && (status === 403 || status === 404)) return {status};
    if (result.status || ![200, 204].includes(status)) throw Error(where + ' HTTP ' + status);
    if (status === 204 || method === 'PUT') return {status};
    try {
        return {status, data: JSON.parse(result.stdout.split(/\r?\n\r?\n/)[1])};
    } catch {
        throw Error(where + ' 响应格式异常');
    }
}

function read(path) {
    const {data, status} = api(path);
    if (!data) throw Error('GET ' + (path || repo) + ' HTTP ' + status + '，请检查访问权限');
    return data;
}

function protection(isPrivate) {
    const path = branch + '/protection';
    const result = api(path);
    if (result.status === 403 && isPrivate) {
        return 'HTTP 403，私有仓库的分支保护需要支持该功能的套餐，请核对套餐和管理员令牌权限';
    }
    let rule = result.data;
    if (result.status === 404) {
        // A ruleset can protect the branch even if no classic rule is returned.
        const current = read(branch);
        if (current.name !== 'polaris' || current.protected !== false || current.protection?.enabled) {
            return '分支可能已有规则集或状态不明，未覆盖，请人工核对';
        }
        if (!apply) return '尚未设置';
        api(path, 'PUT', {
            enforce_admins: true, allow_force_pushes: false, allow_deletions: false,
            required_status_checks: null, restrictions: null, required_pull_request_reviews: null
        });
        rule = read(path);
    }
    if (!rule) throw Error('无法读取保护设置，HTTP ' + result.status);
    if (rule.enforce_admins?.enabled !== true || rule.allow_force_pushes?.enabled !== false
        || rule.allow_deletions?.enabled !== false) {
        return '现有保护未通过核验，已保留，请核对管理员限制、强推和删除权限';
    }
}

function setting(path, key, desired, alternatives, body) {
    const value = read(path)[key];
    if (value === desired) return;
    if (!alternatives.includes(value)) throw Error('无法识别当前设置，未修改');
    if (!apply) return '待启用';
    api(path, 'PUT', body);
    if (read(path)[key] !== desired) return '写入后核验未通过';
}

function report(label, check) {
    try {
        const issue = check();
        console.log(label + '  ' + (issue || '已核验'));
        if (issue && !process.exitCode) process.exitCode = 2;
    } catch (error) {
        console.error(label + '  ' + error.message);
        process.exitCode = 1;
    }
}

try {
    if (process.argv.length > 3 || (!apply && mode !== '--check')) {
        throw Error('用法  node tools/polaris-protect.cjs [--check|--apply]');
    }
    const info = read('');
    if (info.full_name !== repo || info.default_branch !== 'polaris' || info.permissions?.admin !== true
        || !['private', 'public'].includes(info.visibility) || info.private !== (info.visibility === 'private')) {
        throw Error('仓库、默认分支、可见性或管理员权限不符，已停止');
    }
    console.log([repo, 'polaris', info.visibility, mode].join('  '));
    report('Dependabot 告警（只读）', () => {
        const {status} = api('/vulnerability-alerts');
        if (status === 404) return '未启用或当前令牌不可见';
        if (status !== 204) throw Error('无法核验，HTTP ' + status);
    });
    report('分支保护', () => protection(info.private));
    if (info.private) {
        console.log('私有仓库跳过私密漏洞报告与外部贡献者 Actions 审批');
    } else {
        report('私密漏洞报告', () => setting('/private-vulnerability-reporting', 'enabled', true, [false]));
        const approval_policy = 'all_external_contributors';
        report('外部贡献者 Actions 审批', () => setting('/actions/permissions/fork-pr-contributor-approval',
            'approval_policy', approval_policy, ['first_time_contributors', 'first_time_contributors_new_to_github'],
            {approval_policy}));
    }
} catch (error) {
    console.error(error.message);
    process.exitCode = 1;
}
