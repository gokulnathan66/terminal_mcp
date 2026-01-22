# Security Policy

## Supported Versions

We actively support security updates for the following versions:

| Version | Supported          |
| ------- | ------------------ |
| 2.1.x   | :white_check_mark: |
| 2.0.x   | :white_check_mark: |
| < 2.0   | :x:                |

## Reporting a Vulnerability

We take security vulnerabilities seriously. If you discover a security vulnerability, please follow these steps:

### What NOT to do

- ❌ **Do NOT** open a public GitHub issue
- ❌ **Do NOT** discuss the vulnerability publicly until it's resolved
- ❌ **Do NOT** create a pull request that exposes the vulnerability

### What TO do

1. **Email us directly** at [INSERT SECURITY EMAIL]
2. **Include the following information**:
   - Description of the vulnerability
   - Steps to reproduce the issue
   - Potential impact and severity
   - Suggested fix (if you have one)
   - Your contact information (optional, but helpful for follow-up)

### What to expect

- **Initial Response**: Within 48 hours
- **Status Update**: Within 7 days
- **Resolution Timeline**: Depends on severity
  - **Critical**: As soon as possible (typically within 24-72 hours)
  - **High**: Within 1 week
  - **Medium**: Within 2 weeks
  - **Low**: Within 1 month

We will:
- Acknowledge receipt of your report
- Keep you informed of our progress
- Credit you in the security advisory (if you wish)
- Notify you when the vulnerability is fixed

## Security Best Practices

### For Users

1. **Keep dependencies updated**: Regularly update to the latest version
   ```bash
   npm update
   ```

2. **Use authentication**: Always enable authentication in production
   - Set up API key authentication
   - Use HTTPS/TLS encryption
   - Implement IP allowlisting if possible

3. **Limit access**: Run the daemon with minimal required privileges
   - Use a dedicated user account
   - Restrict file system permissions
   - Use read-only mode when possible

4. **Monitor activity**: Regularly check logs for suspicious activity
   ```bash
   npm run status
   npm run list
   ```

5. **Network security**: 
   - Don't expose the server to the public internet without proper security
   - Use firewall rules to restrict access
   - Consider using a VPN or private network

### For Developers

1. **Never commit secrets**: Use environment variables for sensitive data
2. **Review dependencies**: Regularly audit dependencies for vulnerabilities
   ```bash
   npm audit
   ```
3. **Follow secure coding practices**: See [CONTRIBUTING.md](CONTRIBUTING.md)
4. **Test security changes**: Ensure security fixes don't break functionality

## Known Security Considerations

### Current Limitations

⚠️ **Important**: The current version has the following security limitations:

- **No authentication by default**: The server accepts connections without authentication
- **No rate limiting**: No protection against abuse or DoS attacks
- **Full command execution**: Commands run with the same privileges as the daemon user
- **No command filtering**: All commands are executed without restrictions

### Recommended Production Setup

For production deployments, implement:

1. **Authentication**:
   - API key header authentication
   - Token-based authentication
   - OAuth integration

2. **Rate Limiting**:
   - Request rate limiting per IP
   - Command execution throttling
   - Connection limits

3. **Command Filtering**:
   - Command allowlist/denylist
   - Dangerous command detection
   - Read-only mode option

4. **Network Security**:
   - TLS/HTTPS encryption
   - IP allowlisting
   - VPN/private network deployment

5. **Monitoring**:
   - Log all command executions
   - Monitor for suspicious patterns
   - Set up alerts for anomalies

6. **Access Control**:
   - Run with minimal privileges
   - Use dedicated user accounts
   - Restrict file system access

## Security Updates

### How Updates Are Released

- **Security patches**: Released as patch versions (e.g., 2.1.0 → 2.1.1)
- **Critical vulnerabilities**: Released immediately with a security advisory
- **Non-critical vulnerabilities**: Included in regular releases

### Staying Informed

- **GitHub Security Advisories**: Subscribe to security advisories for this repository
- **Release Notes**: Check release notes for security-related changes
- **CHANGELOG.md**: Review the changelog for security updates

## Disclosure Policy

We follow responsible disclosure practices:

1. **Private reporting**: Vulnerabilities are reported privately
2. **Coordinated disclosure**: We work with reporters to coordinate disclosure
3. **Timely fixes**: We fix vulnerabilities promptly
4. **Public disclosure**: After a fix is released, we may publish a security advisory

## Security Checklist for Contributors

When contributing code, ensure:

- [ ] No hardcoded secrets or credentials
- [ ] Input validation for all user inputs
- [ ] Proper error handling (no information leakage)
- [ ] Dependencies are up-to-date and secure
- [ ] Security considerations documented
- [ ] Tests cover security-related functionality

## Additional Resources

- [OWASP Top 10](https://owasp.org/www-project-top-ten/)
- [Node.js Security Best Practices](https://nodejs.org/en/docs/guides/security/)
- [npm Security](https://docs.npmjs.com/security)

## Contact

For security-related questions or concerns:
- **Email**: [INSERT SECURITY EMAIL]
- **GitHub Security Advisories**: Use the "Report a vulnerability" button on the repository

Thank you for helping keep Terminal MCP secure! 🔒
