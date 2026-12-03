Unicode true
RequestExecutionLevel user

!define MUI_ICON "${__FILEDIR__}\..\..\src-tauri\icons\icon.ico"
!define MUI_UNICON "${MUI_ICON}"
!include "MUI2.nsh"
!include "LogicLib.nsh"
!include "x64.nsh"
!include "FileFunc.nsh"

!ifndef STAGE
  !error "Pass /DSTAGE= with the absolute path to the staged Windows application."
!endif
!ifndef OUTPUT
  !error "Pass /DOUTPUT= with the absolute path to the setup executable."
!endif

Name "Socratica Desktop"
OutFile "${OUTPUT}"
InstallDir "$LOCALAPPDATA\Programs\Socratica Desktop"
!define uninstallKey "Software\Microsoft\Windows\CurrentVersion\Uninstall\Socratica.Desktop"
InstallDirRegKey HKCU "${uninstallKey}" "InstallLocation"
SetCompressor /FINAL zlib
ShowInstDetails show
ShowUninstDetails show
ManifestDPIAware true
VIProductVersion "0.1.0.0"
VIAddVersionKey /LANG=1033 "ProductName" "Socratica Desktop"
VIAddVersionKey /LANG=1033 "ProductVersion" "0.1.0"
VIAddVersionKey /LANG=1033 "FileVersion" "0.1.0"
VIAddVersionKey /LANG=1033 "FileDescription" "Socratica Desktop Setup"
VIAddVersionKey /LANG=1033 "LegalCopyright" "Socratica contributors"

!define MUI_ABORTWARNING
!define MUI_FINISHPAGE_RUN "$INSTDIR\socratica.exe"
!define MUI_FINISHPAGE_RUN_TEXT "Open Socratica"
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "English"

!tempfile payload
!system 'powershell.exe -NoProfile -NonInteractive -ExecutionPolicy Bypass -File "${__FILEDIR__}\installer-files.ps1" -Stage "${STAGE}" -OutputFile "${payload}"' = 0
!include "${payload}"
!delfile "${payload}"

Function .onInit
  SetShellVarContext current
  ${IfNot} ${RunningX64}
    MessageBox MB_OK|MB_ICONSTOP "Socratica requires 64-bit Windows." /SD IDOK
    Abort
  ${EndIf}
FunctionEnd

Function CheckDestination
  ; Only update an installation created by this recipe. Other installs may own this folder.
  FindFirst $1 $2 "$INSTDIR\*.*"
  loop:
    StrCmp $2 "" empty
    StrCmp $2 "." next
    StrCmp $2 ".." next
    FindClose $1
    Goto occupied
  next:
    FindNext $1 $2
    Goto loop
  empty:
    FindClose $1
    Goto done
  occupied:
  ReadRegStr $0 HKCU "${uninstallKey}" "InstallLocation"
  StrCmp $0 "" reject
  StrCmp $0 "$INSTDIR" 0 reject
  IfFileExists "$INSTDIR\Uninstall.exe" done
  reject:
    SetErrorLevel 2
    MessageBox MB_OK|MB_ICONSTOP "Choose an empty folder or the existing Socratica Desktop installation." /SD IDOK
    Abort
  done:
FunctionEnd

Function CheckWebView
  SetRegView 32
  ReadRegStr $0 HKCU "Software\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}" "pv"
  StrCmp $0 "" machine
  StrCmp $0 "0.0.0.0" machine ready
  machine:
    ReadRegStr $0 HKLM "Software\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}" "pv"
    StrCmp $0 "" missing
    StrCmp $0 "0.0.0.0" missing ready
  missing:
!ifdef WEBVIEW2_BOOTSTRAPPER
    InitPluginsDir
    SetOutPath "$PLUGINSDIR"
    File /oname=WebView2Setup.exe "${WEBVIEW2_BOOTSTRAPPER}"
    DetailPrint "Installing Microsoft Edge WebView2 Runtime..."
    ExecWait '"$PLUGINSDIR\WebView2Setup.exe" /silent /install' $0
    StrCmp $0 "0" ready
!endif
    MessageBox MB_OK|MB_ICONSTOP "Socratica needs Microsoft Edge WebView2 Runtime. Install it from developer.microsoft.com/microsoft-edge/webview2 and run setup again." /SD IDOK
    SetErrorLevel 2
    Abort
  ready:
FunctionEnd

Section "Socratica Desktop"
  Call CheckDestination
  Call CheckWebView
  ReadRegStr $0 HKCU "${uninstallKey}" "InstallLocation"
  ${If} $0 != ""
    ${If} $0 != "$INSTDIR"
      MessageBox MB_OK|MB_ICONSTOP "Uninstall the previous Socratica Desktop installation before choosing a different folder." /SD IDOK
      SetErrorLevel 2
      Abort
    ${EndIf}
    IfFileExists "$INSTDIR\Uninstall.exe" 0 stage
    ExecWait '"$INSTDIR\Uninstall.exe" /S _?=$INSTDIR' $1
    ${If} $1 != 0
      SetErrorLevel 2
      Abort
    ${EndIf}
  ${EndIf}
  stage:
  !insertmacro InstallSocraticaFiles
  SetOutPath "$INSTDIR"
  WriteUninstaller "$INSTDIR\Uninstall.exe"
  CreateShortcut "$SMPROGRAMS\Socratica Desktop.lnk" "$INSTDIR\socratica.exe" "" "$INSTDIR\socratica.exe"
  WriteRegStr HKCU "${uninstallKey}" "DisplayName" "Socratica Desktop"
  WriteRegStr HKCU "${uninstallKey}" "DisplayVersion" "0.1.0"
  WriteRegStr HKCU "${uninstallKey}" "Publisher" "Socratica"
  WriteRegStr HKCU "${uninstallKey}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${uninstallKey}" "DisplayIcon" "$INSTDIR\socratica.exe,0"
  WriteRegStr HKCU "${uninstallKey}" "UninstallString" '"$INSTDIR\Uninstall.exe"'
  WriteRegStr HKCU "${uninstallKey}" "QuietUninstallString" '"$INSTDIR\Uninstall.exe" /S'
  WriteRegDWORD HKCU "${uninstallKey}" "NoModify" 1
  WriteRegDWORD HKCU "${uninstallKey}" "NoRepair" 1
  ${GetSize} "$INSTDIR" "/S=0K" $0 $1 $2
  WriteRegDWORD HKCU "${uninstallKey}" "EstimatedSize" $0
SectionEnd

Section "Uninstall"
  SetShellVarContext current
  !insertmacro RemoveSocraticaFiles
  Delete "$INSTDIR\Uninstall.exe"
  RMDir "$INSTDIR"
  ReadRegStr $0 HKCU "${uninstallKey}" "InstallLocation"
  ${If} $0 == "$INSTDIR"
    Delete "$SMPROGRAMS\Socratica Desktop.lnk"
    DeleteRegKey HKCU "${uninstallKey}"
  ${EndIf}
SectionEnd

