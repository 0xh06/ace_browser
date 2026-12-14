Get-CimInstance Win32_Process -Filter "ProcessId=23920" | Format-List ProcessId,Name,ExecutablePath,CommandLine
Get-NetTCPConnection -State Listen | Where-Object { $_.LocalPort -in 3215,3216,3217,52512,49870,49879 } | Select-Object LocalAddress,LocalPort,OwningProcess | Format-Table -AutoSize
