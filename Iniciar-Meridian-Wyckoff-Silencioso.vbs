Set fso = CreateObject("Scripting.FileSystemObject")
Set shell = CreateObject("WScript.Shell")
baseDir = fso.GetParentFolderName(WScript.ScriptFullName)
batPath = baseDir & "\Iniciar-Meridian-Wyckoff.bat"
shell.CurrentDirectory = baseDir
shell.Run "cmd.exe /c """ & batPath & """ --bg", 0, False
