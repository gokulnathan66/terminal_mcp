/**
 * Terminal Event Journal
 * 
 * Append-only log of all PTY output.
 * This is the SOURCE OF TRUTH for terminal state.
 * 
 * Key principles:
 * - Shell-agnostic (no prompt parsing)
 * - No command detection (works with vim, ssh, REPLs)
 * - Bounded memory (auto-trims old data)
 * - Per-consumer read cursors
 */

export class TerminalEventJournal {
  /**
   * @param {Object} options
   * @param {number} options.maxSize - Maximum bytes to retain (default 500KB)
   */
  constructor({ maxSize = 500_000 } = {}) {
    this.entries = [];
    this.maxSize = maxSize;
    this.totalSize = 0;
    this.lastReadIndex = new Map(); // Track read position per consumer
    this.globalIndex = 0; // Monotonically increasing index
  }

  /**
   * Append a chunk of PTY output to the journal
   * @param {string} chunk - Raw PTY output
   */
  append(chunk) {
    const entry = {
      index: this.globalIndex++,
      ts: Date.now(),
      data: chunk
    };

    this.entries.push(entry);
    this.totalSize += chunk.length;

    // Trim old data to stay within bounds
    while (this.totalSize > this.maxSize && this.entries.length > 1) {
      const removed = this.entries.shift();
      this.totalSize -= removed.data.length;
    }
  }

  /**
   * Read journal entries since a given index
   * @param {Object} options
   * @param {number} options.sinceIndex - Start reading from this index (default 0)
   * @param {number} options.maxChars - Maximum characters to return (default 10000)
   * @returns {{output: string, nextIndex: number, entryCount: number}}
   */
  read({ sinceIndex = 0, maxChars = 10_000 } = {}) {
    let output = "";
    let entryCount = 0;
    let lastIndex = sinceIndex;

    for (const entry of this.entries) {
      // Skip entries before our cursor
      if (entry.index < sinceIndex) continue;

      // Check if adding this would exceed max
      if (output.length + entry.data.length > maxChars) {
        // Add partial if we have nothing yet
        if (output.length === 0) {
          output = entry.data.slice(0, maxChars);
          lastIndex = entry.index;
          entryCount = 1;
        }
        break;
      }

      output += entry.data;
      lastIndex = entry.index;
      entryCount++;
    }

    return {
      output,
      nextIndex: lastIndex + 1,
      entryCount,
      totalEntries: this.entries.length,
      oldestIndex: this.entries.length > 0 ? this.entries[0].index : 0
    };
  }

  /**
   * Read entries since last read for a specific consumer
   * @param {string} consumerId - Unique identifier for the consumer
   * @param {number} maxChars - Maximum characters to return
   * @returns {{output: string, nextIndex: number, entryCount: number}}
   */
  readSince(consumerId, maxChars = 10_000) {
    const sinceIndex = this.lastReadIndex.get(consumerId) || 0;
    const result = this.read({ sinceIndex, maxChars });
    this.lastReadIndex.set(consumerId, result.nextIndex);
    return result;
  }

  /**
   * Get the current read position for a consumer
   * @param {string} consumerId
   * @returns {number}
   */
  getReadPosition(consumerId) {
    return this.lastReadIndex.get(consumerId) || 0;
  }

  /**
   * Set the read position for a consumer
   * @param {string} consumerId
   * @param {number} index
   */
  setReadPosition(consumerId, index) {
    this.lastReadIndex.set(consumerId, index);
  }

  /**
   * Get journal statistics
   * @returns {{totalSize: number, entryCount: number, oldestTs: number, newestTs: number}}
   */
  stats() {
    return {
      totalSize: this.totalSize,
      entryCount: this.entries.length,
      globalIndex: this.globalIndex,
      oldestTs: this.entries.length > 0 ? this.entries[0].ts : null,
      newestTs: this.entries.length > 0 ? this.entries[this.entries.length - 1].ts : null,
      oldestIndex: this.entries.length > 0 ? this.entries[0].index : 0
    };
  }

  /**
   * Get recent output (tail)
   * @param {number} maxChars - Maximum characters to return
   * @returns {string}
   */
  tail(maxChars = 5_000) {
    let output = "";
    
    // Read from end backwards
    for (let i = this.entries.length - 1; i >= 0; i--) {
      const entry = this.entries[i];
      if (entry.data.length + output.length > maxChars) {
        // Take partial from beginning of this entry
        const remaining = maxChars - output.length;
        output = entry.data.slice(-remaining) + output;
        break;
      }
      output = entry.data + output;
    }
    
    return output;
  }

  /**
   * Clear the journal
   */
  clear() {
    this.entries = [];
    this.totalSize = 0;
    this.lastReadIndex.clear();
    // Don't reset globalIndex - keeps monotonic property
  }
}
