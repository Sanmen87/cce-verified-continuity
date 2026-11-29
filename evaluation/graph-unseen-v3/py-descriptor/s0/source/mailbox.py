class Mailbox:
    @property
    def handler(self):
        return self._callback
    def direct(self):
        return self.handler()
    def normal(self):
        return 6
    def plain(self):
        return self.normal()

class Child(Mailbox):
    def relay(self):
        return self.handler()

def invoke(callback):
    return callback()
