//! Asks the system to let the studio work at its full pace while it has something to finish: a Mac slows down a
//! program whose window is covered, a hundredfold on a busy one, and an export or an AI's call goes on behind others.

/// For as long as this is there.
pub struct Awake {
    #[cfg(target_os = "macos")]
    _activity: mac::Activity,
}

impl Awake {
    /// `why`: what is being done, for the system's own lists. `through`: the computer does not go to sleep by itself either.
    #[cfg_attr(not(target_os = "macos"), expect(unused_variables))]
    pub fn new(why: &str, through: bool) -> Self {
        Self {
            #[cfg(target_os = "macos")]
            _activity: mac::Activity::begin(why, through),
        }
    }
}

#[cfg(target_os = "macos")]
mod mac {
    use objc2::rc::Retained;
    use objc2::runtime::{NSObjectProtocol, ProtocolObject};
    use objc2_foundation::{NSActivityOptions, NSProcessInfo, NSString};

    pub struct Activity(Retained<ProtocolObject<dyn NSObjectProtocol>>);

    // SAFETY: it is only ever handed back to NSProcessInfo, which may be called from any thread.
    unsafe impl Send for Activity {}
    // SAFETY: nothing is done with it through a shared reference.
    unsafe impl Sync for Activity {}

    impl Activity {
        pub fn begin(why: &str, through: bool) -> Self {
            let options = if through { NSActivityOptions::UserInitiated } else { NSActivityOptions::UserInitiatedAllowingIdleSystemSleep };
            Self(NSProcessInfo::processInfo().beginActivityWithOptions_reason(options, &NSString::from_str(why)))
        }
    }

    impl Drop for Activity {
        fn drop(&mut self) {
            // SAFETY: it is what beginActivity gave, and is ended this once.
            unsafe { NSProcessInfo::processInfo().endActivity(&self.0) };
        }
    }
}
