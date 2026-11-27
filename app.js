"use strict";

let wasmCalc = null;
let wasmSci = null;

let tokens = [];
let ansStack = []; // Simple LIFO stack storing past evaluated results
let lastResult = "0";
let justEvaluated = false;

const PREFIX_FUNCS = new Set([1, 2, 3, 4, 6, 7]); // sin, cos, tan, √, ln, log
const POSTFIX_MAP = { 5: "²", 8: "!", 9: "⁻¹" };    // x², n!, 1/x
const CONST_MAP = { 10: "π", 11: "e" };

const FUNC_CODES = {
  "sin(": 1,
  "cos(": 2,
  "tan(": 3,
  "√(": 4,
  "ln(": 6,
  "log(": 7
};

const POSTFIX_CODES = {
  "²": 5,
  "!": 8,
  "⁻¹": 9
};

const BINARY_OPS = new Set(["+", "-", "*", "/", "^", "%"]);
const POSTFIX_OPS = new Set(["²", "!", "⁻¹"]);
const CONSTANTS = new Set(["π", "e", "Ans"]);

const displayEl = document.getElementById("display");
const historyEl = document.getElementById("history");

async function initWasm() {
  try {
    const res = await fetch("./test.wasm");
    const bytes = await res.arrayBuffer();
    const { instance } = await WebAssembly.instantiate(bytes);

    wasmCalc = instance.exports.calculate;
    wasmSci = instance.exports.scientific;

    document.getElementById("dot").classList.add("ready");
    document.getElementById("statusText").textContent = "WASM READY";
  } catch (err) {
    document.getElementById("statusText").textContent = "WASM ERROR";
    displayEl.textContent = "Load Error";
    console.error(err);
  }
}

function formatResult(num) {
  if (Number.isNaN(num) || !Number.isFinite(num)) return "Math Error";
  return parseFloat(num.toPrecision(12)).toString();
}

function getLastAns() {
  return ansStack.length > 0 ? ansStack[ansStack.length - 1] : "0";
}

function isNumberToken(tok) {
  return tok !== undefined && /^-?\d+(\.\d*)?$/.test(tok);
}

function isOpenBracket(tok) {
  return tok === "(" || Object.hasOwn(FUNC_CODES, tok);
}

function endsWithValue(tok) {
  return isNumberToken(tok) || tok === ")" || CONSTANTS.has(tok) || POSTFIX_OPS.has(tok);
}

function getUnclosedCount() {
  let count = 0;
  for (const tok of tokens) {
    if (isOpenBracket(tok)) count++;
    else if (tok === ")") count--;
  }
  return count;
}

function formatExpression(tokList) {
  const prettyOp = { "*": "×", "/": "÷", "-": "−", "%": " mod " };
  let out = "";

  for (let i = 0; i < tokList.length; i++) {
    const tok = tokList[i];
    const prev = tokList[i - 1];

    if (BINARY_OPS.has(tok)) {
      const isUnaryMinus = tok === "-" && (i === 0 || isOpenBracket(prev) || BINARY_OPS.has(prev));
      out += isUnaryMinus ? "−" : ` ${prettyOp[tok] || tok} `;
    } else {
      out += tok;
    }
  }
  return out || "0";
}

function updateScreen() {
  if (justEvaluated) {
    displayEl.textContent = lastResult;
  } else {
    historyEl.textContent = "";
    displayEl.textContent = formatExpression(tokens);
  }
  displayEl.scrollLeft = displayEl.scrollWidth;
}

function clearAll() {
  tokens = [];
  lastResult = "0";
  justEvaluated = false;
  historyEl.textContent = "";
  updateScreen();
}

function inputDigit(digit) {
  if (justEvaluated) {
    tokens = [];
    justEvaluated = false;
  }

  const last = tokens[tokens.length - 1];

  if (isNumberToken(last)) {
    if (digit === "." && last.includes(".")) return;
    if (last === "0" && digit !== ".") {
      tokens[tokens.length - 1] = digit;
    } else if (last === "-0" && digit !== ".") {
      tokens[tokens.length - 1] = "-" + digit;
    } else {
      tokens[tokens.length - 1] = last + digit;
    }
  } else {
    if (last === ")" || CONSTANTS.has(last) || POSTFIX_OPS.has(last)) {
      tokens.push("*");
    }
    tokens.push(digit === "." ? "0." : digit);
  }

  updateScreen();
}

function inputBracket(paren) {
  if (justEvaluated) {
    tokens = [];
    justEvaluated = false;
  }

  const last = tokens[tokens.length - 1];

  if (paren === "(") {
    if (endsWithValue(last)) {
      tokens.push("*");
    }
    tokens.push("(");
  } else if (paren === ")") {
    if (getUnclosedCount() > 0 && endsWithValue(last)) {
      tokens.push(")");
    }
  }

  updateScreen();
}

function inputAns() {
  if (justEvaluated) {
    tokens = [];
    justEvaluated = false;
  }

  const last = tokens[tokens.length - 1];
  if (endsWithValue(last)) {
    tokens.push("*");
  }
  tokens.push("Ans");
  updateScreen();
}

function handleOperator(op) {
  if (!wasmCalc) return;

  if (justEvaluated) {
    tokens = lastResult !== "Math Error" ? ["Ans"] : ["0"];
    justEvaluated = false;
  }

  const last = tokens[tokens.length - 1];

  if (tokens.length === 0) {
    if (op === "-") {
      tokens.push("-");
    } else {
      tokens.push("0", op);
    }
  } else if (isOpenBracket(last)) {
    if (op === "-") {
      tokens.push("-");
    }
  } else if (BINARY_OPS.has(last)) {
    if (op === "-" && last !== "+" && last !== "-") {
      tokens.push("-");
    } else {
      tokens[tokens.length - 1] = op;
    }
  } else if (endsWithValue(last)) {
    tokens.push(op);
  }

  updateScreen();
}

function handleScientific(code, label) {
  if (!wasmSci) return;

  if (Object.hasOwn(CONST_MAP, code)) {
    if (justEvaluated) {
      tokens = [];
      justEvaluated = false;
    }
    const last = tokens[tokens.length - 1];
    if (endsWithValue(last)) {
      tokens.push("*");
    }
    tokens.push(CONST_MAP[code]);
    updateScreen();
    return;
  }

  if (PREFIX_FUNCS.has(code)) {
    if (justEvaluated) {
      tokens = [];
      justEvaluated = false;
    }
    const last = tokens[tokens.length - 1];
    if (endsWithValue(last)) {
      tokens.push("*");
    }
    tokens.push(`${label}(`);
    updateScreen();
    return;
  }

  if (Object.hasOwn(POSTFIX_MAP, code)) {
    if (justEvaluated) {
      if (lastResult === "Math Error") return;
      tokens = ["Ans"];
      justEvaluated = false;
    }
    const last = tokens[tokens.length - 1];
    if (endsWithValue(last)) {
      tokens.push(POSTFIX_MAP[code]);
      updateScreen();
    }
  }
}

function evaluateTokens(rawTokens) {
  const values = [];
  const ops = [];

  const precedence = {
    "+": 2,
    "-": 2,
    "*": 3,
    "/": 3,
    "%": 3,
    "u-": 3.5,
    "^": 4
  };

  const rightAssociative = new Set(["^", "u-"]);

  function applyOp(op) {
    if (op === "u-") {
      if (values.length < 1) return false;
      const a = values.pop();
      values.push(wasmCalc(0, a, "-".charCodeAt(0)));
      return true;
    }
    if (Object.hasOwn(FUNC_CODES, op)) {
      if (values.length < 1) return false;
      const a = values.pop();
      values.push(wasmSci(a, FUNC_CODES[op]));
      return true;
    }
    if (values.length < 2) return false;
    const b = values.pop();
    const a = values.pop();
    values.push(wasmCalc(a, b, op.charCodeAt(0)));
    return true;
  }

  for (let i = 0; i < rawTokens.length; i++) {
    const tok = rawTokens[i];
    const prev = rawTokens[i - 1];

    if (tok === ")" && isOpenBracket(prev)) return NaN;

    if (isNumberToken(tok)) {
      values.push(parseFloat(tok));
    } else if (tok === "Ans") {
      values.push(parseFloat(getLastAns()));
    } else if (CONSTANTS.has(tok)) {
      values.push(wasmSci(0, tok === "π" ? 10 : 11));
    } else if (POSTFIX_OPS.has(tok)) {
      if (values.length < 1) return NaN;
      const a = values.pop();
      values.push(wasmSci(a, POSTFIX_CODES[tok]));
    } else if (isOpenBracket(tok)) {
      ops.push(tok);
    } else if (tok === ")") {
      while (ops.length > 0 && !isOpenBracket(ops[ops.length - 1])) {
        if (!applyOp(ops.pop())) return NaN;
      }
      if (ops.length === 0) return NaN;
      const openTok = ops.pop();
      if (Object.hasOwn(FUNC_CODES, openTok)) {
        if (!applyOp(openTok)) return NaN;
      }
    } else if (BINARY_OPS.has(tok)) {
      const isUnaryMinus = tok === "-" && (i === 0 || isOpenBracket(prev) || BINARY_OPS.has(prev));
      const op = isUnaryMinus ? "u-" : tok;

      while (ops.length > 0) {
        const top = ops[ops.length - 1];
        if (isOpenBracket(top)) break;

        const pTop = precedence[top];
        const pCur = precedence[op];
        if (pTop > pCur || (pTop === pCur && !rightAssociative.has(op))) {
          if (!applyOp(ops.pop())) return NaN;
        } else {
          break;
        }
      }
      ops.push(op);
    }
  }

  while (ops.length > 0) {
    const top = ops.pop();
    if (isOpenBracket(top)) return NaN;
    if (!applyOp(top)) return NaN;
  }

  return values.length === 1 ? values[0] : NaN;
}

function handleEquals() {
  if (!wasmCalc || !wasmSci || tokens.length === 0 || justEvaluated) return;

  const evalList = [...tokens];

  while (evalList.length > 0 && BINARY_OPS.has(evalList[evalList.length - 1])) {
    evalList.pop();
  }
  if (evalList.length === 0) return;

  let openCount = 0;
  for (const tok of evalList) {
    if (isOpenBracket(tok)) openCount++;
    else if (tok === ")") openCount--;
  }
  while (openCount > 0) {
    evalList.push(")");
    openCount--;
  }

  const rawResult = evaluateTokens(evalList);
  lastResult = formatResult(rawResult);

  if (lastResult !== "Math Error") {
    ansStack.push(lastResult);
  }

  historyEl.textContent = `${formatExpression(evalList)} =`;
  justEvaluated = true;
  updateScreen();
}

function handleDelete() {
  if (justEvaluated) {
    clearAll();
    return;
  }
  if (tokens.length === 0) return;

  const last = tokens[tokens.length - 1];
  if (isNumberToken(last) && last.length > 1) {
    const trimmed = last.slice(0, -1);
    if (trimmed === "-") tokens.pop();
    else tokens[tokens.length - 1] = trimmed;
  } else {
    tokens.pop();
  }

  updateScreen();
}

function handleSign() {
  if (justEvaluated) {
    if (lastResult === "Math Error" || lastResult === "0") return;
    tokens = ["-", "Ans"];
    justEvaluated = false;
    updateScreen();
    return;
  }

  if (tokens.length === 0) {
    tokens.push("-");
    updateScreen();
    return;
  }

  const last = tokens[tokens.length - 1];
  const prev = tokens[tokens.length - 2];

  if (isNumberToken(last)) {
    if (last === "0" || last === "0.") return;
    tokens[tokens.length - 1] = last.startsWith("-") ? last.slice(1) : "-" + last;
  } else if (CONSTANTS.has(last)) {
    if (prev === "-") {
      tokens.splice(tokens.length - 2, 1);
    } else {
      tokens.splice(tokens.length - 1, 0, "-");
    }
  } else if (last === "-") {
    tokens.pop();
  } else if (isOpenBracket(last) || BINARY_OPS.has(last)) {
    tokens.push("-");
  }

  updateScreen();
}

document.querySelector(".keypad").addEventListener("click", (e) => {
  const btn = e.target.closest("button");
  if (!btn) return;

  if (btn.dataset.num !== undefined) {
    inputDigit(btn.dataset.num);
  } else if (btn.dataset.paren !== undefined) {
    inputBracket(btn.dataset.paren);
  } else if (btn.dataset.op !== undefined) {
    handleOperator(btn.dataset.op);
  } else if (btn.dataset.sci !== undefined) {
    handleScientific(parseInt(btn.dataset.sci, 10), btn.dataset.label);
  } else if (btn.dataset.action === "ans") {
    inputAns();
  } else if (btn.dataset.action === "equals") {
    handleEquals();
  } else if (btn.dataset.action === "clear") {
    clearAll();
  } else if (btn.dataset.action === "del") {
    handleDelete();
  } else if (btn.dataset.action === "sign") {
    handleSign();
  }
});

// Keyboard support
window.addEventListener("keydown", (e) => {
  if ((e.key >= "0" && e.key <= "9") || e.key === ".") inputDigit(e.key);
  if (e.key === "(" || e.key === ")") inputBracket(e.key);
  if (["+", "-", "*", "/", "^", "%"].includes(e.key)) handleOperator(e.key);
  if (e.key === "a" || e.key === "A") inputAns();
  if (e.key === "Enter" || e.key === "=") {
    e.preventDefault();
    handleEquals();
  }
  if (e.key === "Backspace") handleDelete();
  if (e.key === "Escape") clearAll();
});

initWasm();