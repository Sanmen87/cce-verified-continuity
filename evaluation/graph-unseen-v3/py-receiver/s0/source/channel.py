class Channel:
    def known(self):
        return 1
    def normal(self):
        return self.known() + 1
    @staticmethod
    def external(self):
        return self.known() + 0
    @staticmethod
    def payload(value):
        return value.known()
    def replaced(self, value):
        self = value
        return self.known()

class Child(Channel):
    def relay(self):
        return self.known()
