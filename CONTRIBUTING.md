# Contributing to Terminal MCP

Thank you for your interest in contributing to Terminal MCP! This document provides guidelines and instructions for contributing to the project.

## Table of Contents

- [Code of Conduct](#code-of-conduct)
- [Getting Started](#getting-started)
- [Development Setup](#development-setup)
- [Code Standards](#code-standards)
- [Testing Guidelines](#testing-guidelines)
- [Pull Request Process](#pull-request-process)
- [Review Process](#review-process)
- [Architecture Guidelines](#architecture-guidelines)
- [Documentation Standards](#documentation-standards)
- [Questions and Support](#questions-and-support)

## Code of Conduct

This project adheres to a Code of Conduct that all contributors are expected to follow. Please read [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md) before contributing.

## Getting Started

1. **Fork the repository** on GitHub
2. **Clone your fork** locally:
   ```bash
   git clone https://github.com/yourusername/terminal-mcp.git
   cd terminal-mcp
   ```
3. **Add the upstream remote**:
   ```bash
   git remote add upstream https://github.com/originalowner/terminal-mcp.git
   ```
4. **Create a branch** for your changes:
   ```bash
   git checkout -b feature/your-feature-name
   # or
   git checkout -b fix/your-bug-fix
   ```

## Development Setup

### Prerequisites

- Node.js v16 or higher
- npm or yarn
- Git

### Installation

1. Install dependencies:
   ```bash
   npm install
   ```

2. Create a `.env` file (optional, for local development):
   ```bash
   PORT=3333
   PROJECT_ROOT=/path/to/your/project
   SHELL=/bin/zsh
   ```

### Running Locally

```bash
# Start the daemon
npm start

# Or run in development mode with auto-reload (if configured)
npm run dev
```

### Verifying Your Setup

```bash
# Check status
npm run status

# List terminals
npm run list

# Test HTTP endpoint
curl http://localhost:3333/health
```

## Code Standards

### JavaScript Style

- Use ES6+ features (modules, async/await, etc.)
- Follow consistent naming conventions:
  - `camelCase` for variables and functions
  - `PascalCase` for classes
  - `UPPER_SNAKE_CASE` for constants
- Use meaningful variable and function names
- Keep functions focused and single-purpose
- Add JSDoc comments for public APIs

### Code Formatting

- Use consistent indentation (2 spaces)
- Use semicolons
- Maximum line length: 100 characters (soft limit)
- Use trailing commas in multi-line objects/arrays

### File Organization

```
src/
├── config/          # Configuration constants
├── http/            # HTTP server and routes
├── mcp/             # MCP server implementation
├── pty/             # PTY management
└── utils/           # Utility functions
```

### Example Code Style

```javascript
/**
 * Executes a command in the specified PTY
 * @param {string} command - The command to execute
 * @param {string} projectRoot - Optional project root path
 * @returns {Promise<Object>} Execution result with output and exit code
 */
async function executeCommand(command, projectRoot = null) {
  // Implementation
}
```

## Testing Guidelines

### Writing Tests

- Write tests for new features and bug fixes
- Use descriptive test names that explain what is being tested
- Follow the AAA pattern: Arrange, Act, Assert
- Test both success and error cases
- Mock external dependencies

### Running Tests

```bash
# Run all tests
npm test

# Run tests in watch mode (if configured)
npm run test:watch

# Run tests with coverage
npm run test:coverage
```

### Test Structure

```javascript
describe('PtyManager', () => {
  describe('getPty', () => {
    it('should create a new PTY if one does not exist', () => {
      // Test implementation
    });

    it('should return existing PTY if one exists', () => {
      // Test implementation
    });
  });
});
```

## Pull Request Process

### Before Submitting

1. **Update documentation** if you've changed APIs or added features
2. **Add tests** for new functionality
3. **Run tests** and ensure they pass
4. **Check linting** (if configured): `npm run lint`
5. **Update CHANGELOG.md** with your changes

### Branch Naming

Use descriptive branch names:
- `feature/description` - New features
- `fix/description` - Bug fixes
- `docs/description` - Documentation changes
- `refactor/description` - Code refactoring
- `test/description` - Test additions/updates

### Commit Messages

Follow [Conventional Commits](https://www.conventionalcommits.org/):

```
type(scope): subject

body (optional)

footer (optional)
```

**Types:**
- `feat`: New feature
- `fix`: Bug fix
- `docs`: Documentation changes
- `style`: Code style changes (formatting, etc.)
- `refactor`: Code refactoring
- `test`: Test additions/updates
- `chore`: Maintenance tasks

**Examples:**
```
feat(pty): add support for custom shell environment

fix(http): handle connection errors gracefully

docs(readme): update installation instructions
```

### PR Description Template

When creating a PR, include:

```markdown
## Description
Brief description of changes

## Type of Change
- [ ] Bug fix
- [ ] New feature
- [ ] Breaking change
- [ ] Documentation update
- [ ] Code refactoring
- [ ] Performance improvement
- [ ] Test addition/update

## Related Issues
Closes #123
Related to #456

## Changes Made
- Change 1
- Change 2
- Change 3

## Testing
- [ ] Tests pass locally
- [ ] Added tests for new functionality
- [ ] Updated existing tests if needed
- [ ] Tested manually: [describe manual testing]

## Checklist
- [ ] Code follows project style guidelines
- [ ] Self-review completed
- [ ] Comments added for complex code
- [ ] Documentation updated
- [ ] No new warnings generated
- [ ] Tests added/updated
- [ ] CHANGELOG.md updated
```

## Review Process

### What Reviewers Look For

- **Correctness**: Does the code work as intended?
- **Code Quality**: Is the code clean, readable, and maintainable?
- **Tests**: Are there adequate tests?
- **Documentation**: Is the code documented appropriately?
- **Performance**: Are there any performance concerns?
- **Security**: Are there any security issues?

### Responding to Feedback

- Be open to feedback and suggestions
- Ask questions if something is unclear
- Make requested changes promptly
- Update your PR when you've addressed feedback

## Architecture Guidelines

### Design Principles

1. **Separation of Concerns**: Each module should have a single responsibility
2. **Composition over Inheritance**: Prefer composition
3. **Dependency Injection**: Pass dependencies as parameters
4. **Error Handling**: Handle errors gracefully with meaningful messages
5. **Resource Management**: Clean up resources (PTY processes, connections)

### Module Structure

- **Config**: Pure configuration constants, no logic
- **Handlers**: Business logic for MCP tool handlers
- **Managers**: Stateful managers (e.g., PtyManager)
- **Utils**: Pure utility functions
- **HTTP**: HTTP server setup and routes

### Adding New Features

1. **Plan**: Discuss major features in an issue first
2. **Design**: Consider the architecture and impact
3. **Implement**: Follow code standards and add tests
4. **Document**: Update README and API docs
5. **Test**: Ensure all tests pass

## Documentation Standards

### Code Comments

- Use JSDoc for public APIs
- Explain "why" not "what" in complex logic
- Keep comments up-to-date with code changes

### README Updates

- Update README when adding features
- Include usage examples
- Update version numbers
- Keep installation instructions current

### API Documentation

- Document all public functions
- Include parameter descriptions
- Include return value descriptions
- Provide usage examples

## Questions and Support

- 💬 **Discussions**: Use GitHub Discussions for questions
- 🐛 **Bug Reports**: Open an issue with the bug template
- 💡 **Feature Requests**: Open an issue with the feature template
- 📧 **Security Issues**: See [SECURITY.md](SECURITY.md)

## Recognition

Contributors will be:
- Listed in the README (if desired)
- Credited in release notes
- Acknowledged in the project

Thank you for contributing to Terminal MCP! 🎉
