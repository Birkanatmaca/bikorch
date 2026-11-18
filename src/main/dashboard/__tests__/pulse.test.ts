import { describe, expect, it } from 'vitest'
import { parseNetstat, parseProcNetDev } from '../pulse'

describe('pulse network parsing', () => {
  it('sums physical interface bytes from netstat -ib and skips loopback and tunnels', () => {
    const output = [
      'Name       Mtu   Network       Address            Ipkts Ierrs     Ibytes    Opkts Oerrs     Obytes  Coll',
      'lo0        16384 <Link#1>                          100     0      5000      100     0       5000     0',
      'en0        1500  <Link#6>    aa:bb:cc:dd:ee:ff      10     0       2000       20     0       3000     0',
      'en0        1500  192.168.1     192.168.1.5          10     -       2000       20     -       3000     -',
      'utun2      1380  <Link#9>                           50     0       9000       50     0       9000     0'
    ].join('\n')
    expect(parseNetstat(output)).toEqual({ rx: 2000, tx: 3000 })
  })

  it('returns null when no interface is found', () => {
    expect(parseNetstat('Name Mtu\n')).toBeNull()
  })

  it('reads /proc/net/dev without loopback', () => {
    const output = [
      'Inter-|   Receive',
      ' face |bytes packets',
      '    lo: 500 5 0 0 0 0 0 0 500 5 0 0 0 0 0 0',
      '  eth0: 1000 10 0 0 0 0 0 0 4000 20 0 0 0 0 0 0'
    ].join('\n')
    expect(parseProcNetDev(output)).toEqual({ rx: 1000, tx: 4000 })
  })
})
