/** Injectable desktop handle for computer-use. Types only. @module @deepseek-ai/dsh-computer-use/types */

/** One computer_use action name. */
export type ComputerAction = 'screenshot' | 'click' | 'type' | 'scroll' | 'wait'

/** Parsed computer_use arguments. */
export type ComputerUseArgs =
  | { action: 'screenshot' }
  | { action: 'click'; x: number; y: number; button?: 'left' | 'right' | 'middle' }
  | { action: 'type'; text: string }
  | { action: 'scroll'; x: number; y: number; deltaX?: number; deltaY?: number }
  | { action: 'wait'; durationMs: number }

/** Host-side desktop driver. Secrets never enter this interface. */
export interface DesktopComputer {
  /**
   * Capture the current frame.
   * @returns PNG bytes.
   */
  screenshot(): Promise<Buffer>
  /**
   * Click at a coordinate.
   * @param x - pixels from left.
   * @param y - pixels from top.
   * @param button - mouse button.
   */
  click(x: number, y: number, button: 'left' | 'right' | 'middle'): Promise<void>
  /**
   * Type text into the focused control.
   * @param text - keystrokes.
   */
  type(text: string): Promise<void>
  /**
   * Scroll at a coordinate.
   * @param x - pixels from left.
   * @param y - pixels from top.
   * @param deltaX - horizontal delta.
   * @param deltaY - vertical delta.
   */
  scroll(x: number, y: number, deltaX: number, deltaY: number): Promise<void>
  /**
   * Wait without sending input.
   * @param durationMs - milliseconds.
   */
  wait(durationMs: number): Promise<void>
}
