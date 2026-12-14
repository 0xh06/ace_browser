@echo off
set JAVA_HOME=C:\Users\an06s\AppData\Roaming\craft-anything\engines\jdk\jdk-25.0.5.1+2
set PATH=%JAVA_HOME%\bin;%PATH%
call "C:\Users\an06s\AppData\Roaming\craft-anything\engines\ghidra\ghidra_12.2_PUBLIC\support\analyzeHeadless.bat" %*
