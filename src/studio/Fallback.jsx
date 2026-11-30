import { Component } from "react";

/**
 * Draws `fallback` instead of its children once they throw: a picture that would not load, a
 * browser without WebGL. Kept apart from the studio so the home page can use it without
 * downloading three.js.
 */
export class Fallback extends Component {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}
