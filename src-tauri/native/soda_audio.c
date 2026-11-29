// Query output activity, never the audio stream itself. The process-list
// selector is optional on older macOS versions; failure means no extra signal.
#include <CoreAudio/CoreAudio.h>
#include <CoreFoundation/CoreFoundation.h>
#include <stdbool.h>
#include <stdlib.h>

bool kuro_soda_output_active(void) {
    AudioObjectPropertyAddress address = {
        kAudioHardwarePropertyProcessObjectList, kAudioObjectPropertyScopeGlobal,
        kAudioObjectPropertyElementMain
    };
    UInt32 bytes = 0;
    if (AudioObjectGetPropertyDataSize(kAudioObjectSystemObject, &address, 0, NULL, &bytes)
            != noErr || bytes == 0) return false;
    AudioObjectID *ids = malloc(bytes);
    if (!ids) return false;
    bool found = false;
    if (AudioObjectGetPropertyData(kAudioObjectSystemObject, &address, 0, NULL, &bytes, ids) == noErr) {
        for (size_t i = 0; i < bytes / sizeof(*ids) && !found; i++) {
            UInt32 active = 0, size = sizeof(active);
            address.mSelector = kAudioProcessPropertyIsRunningOutput;
            if (AudioObjectGetPropertyData(ids[i], &address, 0, NULL, &size, &active) != noErr || !active)
                continue;
            CFStringRef bundle = NULL;
            size = sizeof(bundle);
            address.mSelector = kAudioProcessPropertyBundleID;
            if (AudioObjectGetPropertyData(ids[i], &address, 0, NULL, &size, &bundle) == noErr && bundle) {
                found = CFEqual(bundle, CFSTR("com.soda.music")) ||
                        CFEqual(bundle, CFSTR("com.soda.music.helper")) ||
                        CFStringHasPrefix(bundle, CFSTR("com.soda.music.helper."));
                CFRelease(bundle);
            }
        }
    }
    free(ids);
    return found;
}
