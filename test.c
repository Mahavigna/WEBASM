#define PI 3.14159265358979323846
#define E  2.71828182845904523536

double my_fabs(double x) {
    return x < 0.0 ? -x : x;
}

double my_sqrt(double x) {
    return __builtin_sqrt(x); // Compiles to a single Wasm f64.sqrt instruction
}

double my_pow(double base, double exp) {
    if (exp == 0.0) return 1.0;
    int neg = exp < 0.0;
    if (neg) exp = -exp;

    long long int_exp = (long long)exp;
    double res = 1.0;
    double b = base;
    while (int_exp > 0) {
        if (int_exp % 2 == 1) res *= b;
        b *= b;
        int_exp /= 2;
    }
    return neg ? (1.0 / res) : res;
}

double my_sin(double deg) {
    double rad = deg * (PI / 180.0);
    double two_pi = 2.0 * PI;

    long long k = (long long)(rad / two_pi);
    rad -= k * two_pi;
    if (rad > PI) rad -= two_pi;
    if (rad < -PI) rad += two_pi;

    double term = rad;
    double sum = rad;
    for (int i = 1; i <= 12; i++) {
        term *= -rad * rad / ((2 * i) * (2 * i + 1));
        sum += term;
    }
    return sum;
}

double my_cos(double deg) {
    return my_sin(90.0 - deg);
}

double my_tan(double deg) {
    double c = my_cos(deg);
    if (my_fabs(c) < 1e-12) return 0.0 / 0.0;
    return my_sin(deg) / c;
}

double my_ln(double x) {
    if (x <= 0.0) return 0.0 / 0.0;
    double y = (x - 1.0) / (x + 1.0);
    double y2 = y * y;
    double sum = 0.0;
    double term = y;
    for (int i = 1; i <= 40; i += 2) {
        sum += term / i;
        term *= y2;
    }
    return 2.0 * sum;
}

double my_factorial(double n) {
    if (n < 0.0 || n > 170.0) return 0.0 / 0.0;
    double res = 1.0;
    for (int i = 2; i <= (int)n; i++) res *= i;
    return res;
}

double calculate(double num1, double num2, int op_code) {
    switch ((char)op_code) {
        case '+': return num1 + num2;
        case '-': return num1 - num2;
        case '*': return num1 * num2;
        case '/': return (num2 != 0.0) ? (num1 / num2) : (0.0 / 0.0);
        case '^': return my_pow(num1, num2);
        case '%': return num1 - ((long long)(num1 / num2)) * num2;
        default:  return num2;
    }
}

double scientific(double x, int func_code) {
    switch (func_code) {
        case 1:  return my_sin(x);
        case 2:  return my_cos(x);
        case 3:  return my_tan(x);
        case 4:  return my_sqrt(x);
        case 5:  return x * x;
        case 6:  return my_ln(x);
        case 7:  return my_ln(x) / my_ln(10.0);
        case 8:  return my_factorial(x);
        case 9:  return (x != 0.0) ? (1.0 / x) : (0.0 / 0.0);
        case 10: return PI;
        case 11: return E;
        default: return x;
    }
}