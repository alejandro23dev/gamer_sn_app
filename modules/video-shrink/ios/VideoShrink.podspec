Pod::Spec.new do |s|
  s.name           = 'VideoShrink'
  s.version        = '1.0.0'
  s.summary        = 'Recorta un video en el propio teléfono'
  s.description    = 'Recorta un video en el propio teléfono con AVFoundation'
  s.license        = 'MIT'
  s.author         = 'Players'
  s.homepage       = 'https://docs.expo.dev/modules/'
  s.platforms      = { :ios => '16.4' }
  s.swift_version  = '5.9'
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'

  s.source_files = '**/*.{h,m,swift}'
  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES'
  }
end
