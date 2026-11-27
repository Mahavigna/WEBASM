async function runBenchmark(iterations = 500_000) {
  if (!wasmCalc || !wasmSci) {
    console.error("Wasm is not loaded yet.");
    return;
  }

  // 1. Apples-to-apples JS port of calculator.c
  const PI = 3.14159265358979323846;
  const E  = 2.71828182845904523536;

  function jsSqrt(x) {
    if (x < 0) return NaN;
    if (x === 0) return 0;
    let guess = x / 2.0;
    for (let i = 0; i < 30; i++) guess = 0.5 * (guess + x / guess);
    return guess;
  }

  function jsSin(deg) {
    let rad = deg * (PI / 180.0);
    while (rad > PI) rad -= 2.0 * PI;
    while (rad < -PI) rad += 2.0 * PI;
    let term = rad, sum = rad;
    for (let i = 1; i <= 12; i++) {
      term *= -rad * rad / ((2 * i) * (2 * i + 1));
      sum += term;
    }
    return sum;
  }

  function jsLn(x) {
    if (x <= 0) return NaN;
    const y = (x - 1) / (x + 1);
    const y2 = y * y;
    let sum = 0.0, term = y;
    for (let i = 1; i <= 40; i += 2) {
      sum += term / i;
      term *= y2;
    }
    return 2.0 * sum;
  }

  function jsCalc(a, b, op) {
    switch (op) {
      case 43: return a + b; // '+'
      case 45: return a - b; // '-'
      case 42: return a * b; // '*'
      case 47: return b !== 0 ? a / b : NaN; // '/'
      default: return b;
    }
  }

  function jsSci(x, code) {
    switch (code) {
      case 1:  return jsSin(x);
      case 4:  return jsSqrt(x);
      case 6:  return jsLn(x);
      case 10: return PI;
      case 11: return E;
      default: return x;
    }
  }

  // 2. Native JS built-ins (hardware-backed C++ intrinsics in the browser)
  function nativeSci(x, code) {
    switch (code) {
      case 1:  return Math.sin(x * (Math.PI / 180));
      case 4:  return Math.sqrt(x);
      case 6:  return Math.log(x);
      default: return x;
    }
  }

  // Benchmark runner helper
  function measure(label, fn) {
    // Warmup phase for JS JIT
    let sink = 0;
    for (let i = 1; i <= 10_000; i++) {
      sink += fn(i);
    }

    const start = performance.now();
    for (let i = 1; i <= iterations; i++) {
      sink += fn(i);
    }
    const elapsedMs = performance.now() - start;

    return {
      Test: label,
      "Total (ms)": Number(elapsedMs.toFixed(2)),
      "ns / op": Number(((elapsedMs * 1_000_000) / iterations).toFixed(2)),
      _sink: sink // Prevents dead-code elimination
    };
  }

  const results = [
    measure("1. Addition: Wasm calculate()", (i) => wasmCalc(i, 42.5, 43)),
    measure("1. Addition: Pure JS",          (i) => jsCalc(i, 42.5, 43)),

    measure("2. sin+ln+sqrt: Wasm scientific()", (i) => wasmSci(i, 1) + wasmSci(i, 6) + wasmSci(i, 4)),
    measure("2. sin+ln+sqrt: JS Taylor/Newton",  (i) => jsSci(i, 1) + jsSci(i, 6) + jsSci(i, 4)),
    measure("2. sin+ln+sqrt: Native Math.*",     (i) => nativeSci(i, 1) + nativeSci(i, 6) + nativeSci(i, 4)),
  ];

  console.table(results.map(({ _sink, ...row }) => row));
}

runBenchmark();