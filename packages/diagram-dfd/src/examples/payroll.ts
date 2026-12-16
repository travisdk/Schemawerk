// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { ExampleSpec } from './build';

/** Et lille lønsystem i Yourdon/DeMarco: kontekstdiagram, niveau 1 og en nedbrudt lønberegning. */
export function payroll(n: (da: string, en: string) => string): ExampleSpec {
  const timesheets = n('Timesedler', 'Timesheets');
  const payslip = n('Lønseddel', 'Payslip');
  const transfers = n('Overførsler', 'Transfers');
  const report = n('Indberetning', 'Tax report');
  const hours = n('Godkendte timer', 'Approved hours');
  const master = n('Stamdata', 'Master data');
  const result = n('Lønresultat', 'Pay result');
  return {
    id: 'payroll',
    title: n('Lønsystem', 'Payroll'),
    notation: 'yourdon',
    elements: [
      { key: 'sys', kind: 'p', name: n('Lønsystem', 'Payroll system') },
      { key: 'emp', kind: 'e', name: n('Medarbejder', 'Employee') },
      { key: 'tax', kind: 'e', name: n('Skattestyrelsen', 'Tax agency') },
      { key: 'bank', kind: 'e', name: n('Bank', 'Bank') },
      { key: 'reg', kind: 'p', name: n('Registrér timer', 'Record hours'), in: 'sys' },
      { key: 'calc', kind: 'p', name: n('Beregn løn', 'Calculate pay'), in: 'sys' },
      { key: 'pay', kind: 'p', name: n('Udbetal og indberet', 'Pay and report'), in: 'sys' },
      { key: 'time', kind: 's', name: n('Timer', 'Hours'), in: 'sys' },
      { key: 'staff', kind: 's', name: n('Medarbejdere', 'Employees'), in: 'sys' },
      { key: 'gross', kind: 'p', name: n('Opgør bruttoløn', 'Total gross pay'), in: 'calc' },
      { key: 'deduct', kind: 'p', name: n('Træk skat', 'Withhold tax'), in: 'calc' },
    ],
    flows: [
      ['emp', 'sys', timesheets],
      ['sys', 'emp', payslip],
      ['sys', 'bank', transfers],
      ['sys', 'tax', report],
      ['reg', 'time', n('Registrerede timer', 'Recorded hours')],
      ['time', 'calc', hours],
      ['staff', 'calc', master],
      ['calc', 'pay', result],
      ['gross', 'deduct', n('Bruttoløn', 'Gross pay')],
    ],
    attach: [
      [timesheets, 'reg'],
      [payslip, 'pay'],
      [transfers, 'pay'],
      [report, 'pay'],
      [hours, 'gross'],
      [master, 'deduct'],
      [result, 'deduct'],
    ],
  };
}
