# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added
- Open source documentation and contribution guidelines
- GitHub issue and pull request templates
- CI/CD workflows
- Dependabot configuration

### Changed

### Deprecated

### Removed

### Fixed

### Security

## [2.1.0] - 2025-01-XX

### Added
- Multi-project PTY support with on-demand PTY creation
- Terminal Event Journal for output history tracking
- Context-aware execution tool (`execute2`) with terminal context
- Terminal read tool (`read_terminal`) for viewing output history
- WebSocket support for real-time terminal attachment
- CLI tool for daemon management (`mcp-terminal`)
- Graceful shutdown handling for PTY processes
- HTTP health check endpoint
- Terminals API endpoint for listing active terminals

### Changed
- Migrated from tmux-based to PTY-native architecture
- Improved terminal output capture and buffering
- Enhanced error handling and resource cleanup

### Fixed
- Fixed PTY process cleanup on shutdown
- Fixed terminal output buffering issues
- Fixed environment variable handling

## [2.0.0] - 2025-01-XX

### Added
- HTTP transport support for MCP protocol
- Express-based HTTP server
- Server-Sent Events (SSE) for MCP communication
- PTY Manager for managing multiple PTY instances
- Support for custom project roots

### Changed
- Major architecture change from tmux to PTY-based execution
- Improved command execution reliability
- Better environment variable handling

## [1.0.0] - 2025-01-XX

### Added
- Initial tmux-based MCP server implementation
- tmux-native command execution
- Sentinel protocol for completion detection
- HTTP transport support
- Shared terminal visibility

### Changed

### Fixed

---

## Version History Notes

- **v2.1.0**: Current stable version with multi-project support
- **v2.0.0**: Major rewrite to PTY-based architecture
- **v1.0.0**: Initial tmux-based implementation

For detailed version history, see git tags and releases.
